// Yandex Cloud Function (Node.js 22), точка входа index.handler
import { randomUUID } from 'node:crypto';
const hits = new Map();
const clean = (v, n = 80) => typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n) : '';
export function parseLead(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return null;
  const phone = clean(b.phone, 20);
  if (!/^\+7\d{10}$/.test(phone) || b.consent !== true) return null;
  const a = b.answers && typeof b.answers === 'object' ? b.answers : {};
  const u = b.utm && typeof b.utm === 'object' ? b.utm : {};
  const referrer = clean(b.referrer, 300);
  return { phone, name: clean(b.name), source: clean(b.source, 20), channel: clean(b.channel, 20), type: clean(b.type, 40), page: clean(b.page, 100),
    answers: { level: clean(a.level), format: clean(a.format), time: clean(a.time) },
    utm: Object.fromEntries(UTM.map(k => [k, clean(u[k], 200)]).filter(([, v]) => v)),
    referrer: /^https?:\/\//.test(referrer) ? referrer : '' };
}
const UTM = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
const FORMS = { quiz: 'Квиз', gift: 'Сертификат', events: 'Корпоратив', holidays: 'Праздник или турнир', sparring: 'Спарринг' };
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const pretty = p => `+7 (${p.slice(2, 5)}) ${p.slice(5, 8)}-${p.slice(8, 10)}-${p.slice(10)}`;
// Сообщение в чат, по образцу «Новая заявка с сайта» (Telegram, parse_mode HTML)
export function message(l) {
  const row = (k, v) => v && `<b>${k}:</b> ${esc(v)}`;
  const main = [row('Телефон', pretty(l.phone)), row('Имя', l.name), row('Форма', FORMS[l.source] || l.source), row('Вариант', l.type),
    row('Уровень', l.answers.level), row('Формат', l.answers.format), row('Время', l.answers.time), row('Связь', l.channel)];
  const from = [...UTM.map(k => row(k, l.utm[k])), row('Источник перехода', l.referrer || 'прямой заход')];
  return ['<b>Новая заявка с сайта</b>', '', ...main.filter(Boolean), '', ...from.filter(Boolean)].join('\n');
}
export const handler = async event => {
  const { ALLOWED_ORIGINS = '', BOT_TOKEN, CHAT_ID } = process.env;
  const h = Object.fromEntries(Object.entries(event.headers || {}).map(([k, v]) => [k.toLowerCase(), v]));
  const allowed = ALLOWED_ORIGINS.split(',').map(s => s.trim()).filter(Boolean).includes(h.origin);
  const headers = { 'Content-Type': 'application/json', Vary: 'Origin', ...(allowed && { 'Access-Control-Allow-Origin': h.origin, 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }) };
  const res = (statusCode, ok) => ({ statusCode, headers, body: JSON.stringify({ ok }) });
  if (!allowed) return res(403, false);
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers, body: '' };
  if (event.httpMethod !== 'POST') return res(405, false);
  // ограничение на один экземпляр функции: не более 5 заявок за 10 минут с адреса
  const ip = event.requestContext?.identity?.sourceIp || '', now = Date.now();
  for (const [k, t] of hits) if (now - t.at(-1) > 600000) hits.delete(k);
  const recent = (hits.get(ip) || []).filter(t => now - t < 600000);
  if (recent.length >= 5) return res(429, false);
  let body;
  try {
    const raw = event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString() : event.body;
    if (!raw || raw.length > 5000) return res(400, false);
    body = JSON.parse(raw);
  } catch { return res(400, false); }
  if (body?.website) return res(200, true); // ловушка для ботов
  const lead = parseLead(body);
  if (!lead) return res(400, false);
  hits.set(ip, [...recent, now]);
  lead.id = randomUUID();
  const notify = async () => {
    if (!BOT_TOKEN || !CHAT_ID) return false;
    const r = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: CHAT_ID, text: message(lead), parse_mode: 'HTML', link_preview_options: { is_disabled: true } }), signal: AbortSignal.timeout(6000) });
    return r.ok;
  };
  const sent = await notify().catch(() => false);
  if (!sent) console.error(`lead ${lead.id}: не доставлена в Telegram`);
  // человек видит «принята» только если бот действительно получил заявку
  return sent ? res(200, true) : res(502, false);
};
