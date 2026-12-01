import test from 'node:test';
import assert from 'node:assert/strict';
import { handler, parseLead, message } from './index.mjs';
const good = { phone: '+79990000000', consent: true, source: 'quiz', answers: { level: 'A' } };
const call = (body, o = {}) => handler({ httpMethod: 'POST', headers: { Origin: 'https://x.ru' }, requestContext: { identity: { sourceIp: Math.random() + '' } }, body: JSON.stringify(body), ...o });
Object.assign(process.env, { ALLOWED_ORIGINS: 'https://x.ru', BOT_TOKEN: 'b', CHAT_ID: '1' });
let last;
const net = ok => { globalThis.fetch = async (u, o) => { last = JSON.parse(o.body); return { ok }; }; };
test('проверка данных', () => { assert.ok(parseLead(good)); assert.equal(parseLead({ ...good, consent: false }), null); assert.equal(parseLead({ ...good, phone: '1' }), null); assert.equal(parseLead([]), null); });
test('сообщение как в образце', () => {
  const m = message(parseLead({ ...good, utm: { utm_source: 'yandex', utm_term: 'теннис <b>', evil: 'x' }, referrer: 'https://yandex.ru/' }));
  assert.ok(m.startsWith('<b>Новая заявка с сайта</b>'));
  assert.ok(m.includes('<b>Телефон:</b> +7 (999) 000-00-00') && m.includes('<b>Уровень:</b> A') && m.includes('<b>Форма:</b> Квиз'));
  assert.ok(m.includes('<b>utm_source:</b> yandex') && m.includes('теннис &lt;b&gt;') && !m.includes('evil'));
  assert.ok(m.includes('<b>Источник перехода:</b> https://yandex.ru/'));
});
test('без меток — прямой заход, чужая ссылка отбрасывается', () => {
  const m = message(parseLead({ ...good, referrer: 'javascript:alert(1)' }));
  assert.ok(m.includes('прямой заход') && !m.includes('utm_') && !m.includes('javascript'));
});
test('чужой сайт', async () => assert.equal((await call(good, { headers: { Origin: 'https://evil.ru' } })).statusCode, 403));
test('доставлено в чат', async () => { net(true); assert.equal((await call(good)).statusCode, 200); assert.equal(last.chat_id, '1'); assert.equal(last.parse_mode, 'HTML'); });
test('бот недоступен — ошибка', async () => { net(false); assert.equal((await call(good)).statusCode, 502); });
test('лимит', async () => { net(true); const o = { requestContext: { identity: { sourceIp: 'z' } } }; for (let i = 0; i < 5; i++) await call(good, o); assert.equal((await call(good, o)).statusCode, 429); });
test('битый JSON', async () => assert.equal((await call(null, { body: '{' })).statusCode, 400));
