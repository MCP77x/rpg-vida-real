/* RPG Vida Real: service worker (offline e chamados) */
const V = 'rpgvr-v10';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png'];

const CALLS = {
  supAm:  ['Suplementos da manhã', 'O sol nasceu, guerreiro. Os suplementos da manhã estão esperando.'],
  wheyAm: ['Whey da manhã', 'Hora de abastecer os músculos. O whey da manhã te chama.'],
  wheyPm: ['Whey da tarde', 'Metade do dia vencida. Segundo whey, para chegar inteiro no tatame.'],
  supPm:  ['Suplementos da noite', 'Antes de descansar, os suplementos da noite. Última missão do dia.'],
  train:  ['Treinar', 'O tatame te espera. Hoje tem treino, guerreiro?'],
  water0: ['Beber água', 'Guerreiro, hidrate-se. Um copo d’água agora.'],
  water1: ['Beber água', 'Sua barra de energia pede água. Mais um copo.'],
  water2: ['Beber água', 'O tatame cobra hidratação. Bora de água.'],
  water3: ['Beber água', 'Um copo agora e o treino de mais tarde agradece.'],
  water4: ['Beber água', 'Última chamada de água do dia. Feche a meta.']
};

self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && k !== 'rpgvr-fonts').map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(r => { const cp = r.clone(); caches.open(V).then(c => c.put('./index.html', cp)); return r; }).catch(() => caches.match('./index.html')));
    return;
  }
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open('rpgvr-fonts').then(c => c.match(req).then(hit => {
      const net = fetch(req).then(r => { c.put(req, r.clone()); return r; }).catch(() => hit);
      return hit || net;
    })));
    return;
  }
  if (url.origin === location.origin) {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => { if (r.ok) { const cp = r.clone(); caches.open(V).then(c => c.put(req, cp)); } return r; })));
  }
});

function readToday() {
  return new Promise(res => {
    try {
      const r = indexedDB.open('rpgvr', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onerror = () => res(null);
      r.onsuccess = () => { const db = r.result; const q = db.transaction('kv').objectStore('kv').get('today'); q.onsuccess = () => { res(q.result || null); db.close(); }; q.onerror = () => { res(null); db.close(); }; };
    } catch (e) { res(null); }
  });
}
function spDate() {
  const p = {}; for (const x of new Intl.DateTimeFormat('en-CA', {timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit'}).formatToParts(new Date())) p[x.type] = x.value;
  return `${p.year}-${p.month}-${p.day}`;
}

function readKV(key) {
  return new Promise(res => {
    try {
      const r = indexedDB.open('rpgvr', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onerror = () => res(null);
      r.onsuccess = () => { const db = r.result; const q = db.transaction('kv').objectStore('kv').get(key); q.onsuccess = () => { res(q.result || null); db.close(); }; q.onerror = () => { res(null); db.close(); }; };
    } catch (e) { res(null); }
  });
}
function spMin() {
  const p = {}; for (const x of new Intl.DateTimeFormat('en-CA', {timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'}).formatToParts(new Date())) p[x.type] = x.value;
  return (+p.hour % 24) * 60 + (+p.minute);
}

/* chamado vindo do agendador. Sem conteúdo: a missão é escolhida pelo horário, com os horários que o app guardou. */
self.addEventListener('push', e => {
  let data = {}; try { data = e.data ? e.data.json() : {}; } catch (err) { data = {}; }
  e.waitUntil(Promise.all([readKV('today'), readKV('slots')]).then(([t, slots]) => {
    let title, body, mission, tag;
    if (data.slot) {
      [title, body] = CALLS[data.slot] || [data.title || 'Missão', data.body || 'O RPG está te chamando.'];
      mission = data.slot.startsWith('water') ? 'water' : data.slot; tag = data.slot;
    } else {
      const now = spMin(); let best = null;
      for (const s of (slots && slots.list) || []) { const d = Math.abs(s.min - now); if (d <= 20 && (!best || d < best.d)) best = Object.assign({d}, s); }
      if (best) { title = best.title; body = best.body; mission = best.mission; tag = best.key; }
      else { title = 'Teste'; body = 'Assim o RPG te chama, mesmo com o app fechado.'; mission = 'water'; tag = 'teste'; }
    }
    const done = mission && t && t.date === spDate() && t.done && t.done[mission];
    const opts = {body: done ? 'Essa missão já está cumprida. Bom trabalho.' : body, tag, renotify: !done, silent: !!done,
      icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', vibrate: done ? [] : [120, 60, 120, 60, 200], data: {url: './?m=' + mission}};
    return self.registration.showNotification(done ? title + ' · feito' : 'O RPG chama: ' + title, opts);
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || './', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({type: 'window', includeUncontrolled: true}).then(list => {
    for (const c of list) { if ('focus' in c) { c.navigate ? c.navigate(url).catch(() => {}) : 0; return c.focus(); } }
    return self.clients.openWindow(url);
  }));
});
