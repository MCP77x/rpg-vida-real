// Envia o "chamado do RPG" (Web Push) para os celulares inscritos.
// Roda no GitHub Actions nos horários do arquivo .github/workflows/chamados.yml.
import webpush from 'web-push';

// horário do cron (UTC) -> missão. Brasília é UTC-3 o ano todo.
const SLOTS = {
  '57 9 * * *':  'supAm',   // 07:00 suplementos da manhã
  '57 11 * * *': 'water0',  // 09:00 água
  '57 12 * * *': 'wheyAm',  // 10:00 whey
  '27 14 * * *': 'water1',  // 11:30 água
  '57 16 * * *': 'water2',  // 14:00 água
  '57 17 * * *': 'wheyPm',  // 15:00 whey
  '57 19 * * *': 'water3',  // 17:00 água
  '57 21 * * *': 'train',   // 19:00 treino
  '27 22 * * *': 'water4',  // 19:30 água
  '57 0 * * *':  'supPm'    // 22:00 suplementos da noite
};
const slot = process.env.SLOT_OVERRIDE || SLOTS[process.env.CRON || ''];
if (!slot) { console.log('Nenhuma missão para este horário:', process.env.CRON); process.exit(0); }

const {VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, PUSH_SUBSCRIPTIONS, SITE_URL} = process.env;
if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY || !PUSH_SUBSCRIPTIONS) { console.log('Chaves ou inscrições ainda não configuradas.'); process.exit(0); }
webpush.setVapidDetails(SITE_URL || 'https://github.com', VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);

let subs = JSON.parse(PUSH_SUBSCRIPTIONS); if (!Array.isArray(subs)) subs = [subs];
let ok = 0;
for (const s of subs) {
  try { await webpush.sendNotification(s, JSON.stringify({slot}), {TTL: 3600, urgency: 'high', topic: slot}); ok++; }
  catch (e) { console.log('Falhou para um aparelho:', e.statusCode, e.statusCode === 404 || e.statusCode === 410 ? '(inscrição expirada, reative no app)' : e.body || e.message); }
}
console.log(`Chamado "${slot}" enviado para ${ok} de ${subs.length} aparelho(s).`);
