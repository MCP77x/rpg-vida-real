// Agendador dos chamados do RPG Vida Real.
// Roda no Cloudflare Workers (plano grátis). Todo minuto confere os horários de quem ligou os avisos
// e manda um Web Push sem conteúdo; o service worker do app escolhe a missão pelo horário.
// As chaves VAPID nascem aqui dentro e ficam guardadas no próprio Durable Object, ninguém precisa copiar.

const CORS = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type'};
const json = (o, status = 200) => new Response(JSON.stringify(o), {status, headers: {...CORS, 'Content-Type': 'application/json'}});
const MAX_USERS = 5;

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, {headers: CORS});
    const url = new URL(req.url);
    if (url.pathname === '/' || url.pathname === '') return new Response('RPG Vida Real: agendador dos chamados no ar. Cole este endereço no app, em Ajustes.', {headers: {...CORS, 'Content-Type': 'text/plain; charset=utf-8'}});
    if (!['/chave', '/inscrever', '/teste', '/sair', '/estado'].includes(url.pathname)) return json({erro: 'caminho desconhecido'}, 404);
    return agenda(env).fetch(req);
  },
  async scheduled(ev, env, ctx) {
    ctx.waitUntil(agenda(env).fetch('https://agenda/tick', {method: 'POST', headers: {'x-tick': '1'}}));
  }
};
const agenda = env => env.AGENDA.get(env.AGENDA.idFromName('rpg'));

/* ---------- utilidades ---------- */
const b64u = buf => { let s = ''; for (const c of new Uint8Array(buf)) s += String.fromCharCode(c); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const txt = s => new TextEncoder().encode(s);
function tzParts(ms, tz) {
  const p = {}; for (const x of new Intl.DateTimeFormat('en-CA', {timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'}).formatToParts(new Date(ms))) p[x.type] = x.value;
  return {date: `${p.year}-${p.month}-${p.day}`, min: (+p.hour % 24) * 60 + (+p.minute)};
}
const okTz = tz => { try { new Intl.DateTimeFormat('en', {timeZone: tz}); return true; } catch (e) { return false; } };

export class Agenda {
  constructor(ctx, env) { this.ctx = ctx; this.st = ctx.storage; }

  async keys() {
    let k = await this.st.get('vapid');
    if (!k) {
      const kp = await crypto.subtle.generateKey({name: 'ECDSA', namedCurve: 'P-256'}, true, ['sign', 'verify']);
      k = {pub: b64u(await crypto.subtle.exportKey('raw', kp.publicKey)), jwk: await crypto.subtle.exportKey('jwk', kp.privateKey)};
      await this.st.put('vapid', k);
    }
    return k;
  }

  async jwt(aud, subject) {
    const k = await this.keys();
    const key = await crypto.subtle.importKey('jwk', k.jwk, {name: 'ECDSA', namedCurve: 'P-256'}, false, ['sign']);
    const head = b64u(txt(JSON.stringify({typ: 'JWT', alg: 'ES256'})));
    const body = b64u(txt(JSON.stringify({aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject})));
    const sig = await crypto.subtle.sign({name: 'ECDSA', hash: 'SHA-256'}, key, txt(head + '.' + body));
    return {token: `${head}.${body}.${b64u(sig)}`, pub: k.pub};
  }

  async push(u) {
    const ep = new URL(u.sub.endpoint);
    const {token, pub} = await this.jwt(ep.origin, u.origin || 'https://github.com');
    const r = await fetch(u.sub.endpoint, {method: 'POST', headers: {TTL: '1800', Urgency: 'high', Authorization: `vapid t=${token}, k=${pub}`, 'Content-Length': '0'}});
    return r.status;
  }

  async users() { return (await this.st.get('users')) || {}; }

  async fetch(req) {
    const url = new URL(req.url), path = url.pathname;
    if (path === '/tick') { if (req.headers.get('x-tick') !== '1') return json({erro: 'não'}, 403); await this.tick(Date.now()); return json({ok: true}); }
    if (path === '/chave') return json({publicKey: (await this.keys()).pub});
    let body = {}; if (req.method === 'POST') { try { body = await req.json(); } catch (e) { return json({erro: 'corpo inválido'}, 400); } }
    const token = String(body.token || url.searchParams.get('token') || '');
    if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return json({erro: 'token inválido'}, 400);
    const users = await this.users();

    if (path === '/inscrever') {
      const sub = body.sub || {};
      if (typeof sub.endpoint !== 'string' || !/^https:\/\//.test(sub.endpoint) || sub.endpoint.length > 1000) return json({erro: 'inscrição inválida'}, 400);
      if (!users[token] && Object.keys(users).length >= MAX_USERS) return json({erro: 'limite de aparelhos atingido'}, 403);
      const slots = (Array.isArray(body.slots) ? body.slots : []).slice(0, 40).map(s => ({min: Math.max(0, Math.min(1439, Math.round(+s.min) || 0)), key: String(s.key || '').slice(0, 40)}));
      const tz = okTz(body.tz) ? body.tz : 'America/Sao_Paulo';
      const origin = /^https:\/\/[^\s]+$/.test(req.headers.get('Origin') || '') ? req.headers.get('Origin') : (users[token] && users[token].origin) || '';
      users[token] = Object.assign(users[token] || {}, {sub: {endpoint: sub.endpoint}, slots, tz, origin, since: (users[token] && users[token].since) || Date.now(), expired: false});
      await this.st.put('users', users);
      return json({ok: true, horarios: slots.length});
    }
    const u = users[token]; if (!u) return json({erro: 'aparelho não inscrito'}, 404);
    if (path === '/estado') return json({ok: true, horarios: u.slots.length, ultimo: u.last || null, ultimoStatus: u.lastStatus || null, expirado: !!u.expired});
    if (path === '/sair') { delete users[token]; await this.st.put('users', users); return json({ok: true}); }
    if (path === '/teste') {
      const delay = Math.max(5, Math.min(120, Math.round(+body.delay) || 20));
      await this.st.put('teste', token); await this.st.setAlarm(Date.now() + delay * 1000);
      return json({ok: true, emSegundos: delay});
    }
    return json({erro: 'caminho desconhecido'}, 404);
  }

  async alarm() {
    const token = await this.st.get('teste'); if (!token) return;
    await this.st.delete('teste');
    const users = await this.users(), u = users[token]; if (!u) return;
    await this.send(users, token, u, Date.now());
    await this.st.put('users', users);
  }

  async send(users, token, u, now) {
    let status = 0; try { status = await this.push(u); } catch (e) { status = -1; }
    u.last = now; u.lastStatus = status;
    if (status === 404 || status === 410) u.expired = true;
    return status;
  }

  // manda os horários que caíram entre o último minuto conferido e agora (cobre um minuto perdido pelo cron)
  async tick(now) {
    const nowMin = Math.floor(now / 60000);
    let last = (await this.st.get('lastTick')) || nowMin - 1;
    if (nowMin - last > 15) last = nowMin - 1; // ficou parado muito tempo: não despeja chamados antigos
    if (nowMin <= last) return;
    const users = await this.users(); let changed = false;
    for (const [token, u] of Object.entries(users)) {
      if (u.expired || !u.slots || !u.slots.length) continue;
      const due = new Set();
      for (let m = last + 1; m <= nowMin; m++) { const p = tzParts(m * 60000, u.tz || 'America/Sao_Paulo'); for (const s of u.slots) if (s.min === p.min) due.add(p.date + '|' + s.key); }
      for (const k of due) { await this.send(users, token, u, now); changed = true; }
    }
    if (changed) await this.st.put('users', users);
    await this.st.put('lastTick', nowMin);
  }
}
