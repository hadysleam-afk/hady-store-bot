import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { makeApp, serve } from './helpers.js';
import { assertProductionReady, loadConfig } from '../src/config.js';
import { verifySignature, parseWebhookPayload } from '../src/whatsapp/cloudApi.js';

const SECRET = 'appsecret';
const sign = (raw) => 'sha256=' + createHmac('sha256', SECRET).update(raw).digest('hex');
const payload = (id, text, from = '201111111111') => JSON.stringify({ entry: [{ changes: [{ value: { messages: [{ id, from, type: 'text', text: { body: text } }] } }] }] });
const metaEnv = { ADAPTER: 'meta', WHATSAPP_TOKEN: 't', WHATSAPP_PHONE_NUMBER_ID: '123', WHATSAPP_APP_SECRET: SECRET, WHATSAPP_VERIFY_TOKEN: 'vt', OWNER_WAID: '209999999999', ADMIN_TOKEN: 'adm' };

function metaApp() {
  const sent = [];
  const sender = { sendText: async (to, text) => { sent.push({ to, text }); } };
  return { ...makeApp(metaEnv, { sender }), sent };
}
const wait = () => new Promise((r) => setTimeout(r, 100));

test('verification handshake', async () => {
  const { app } = metaApp(); const s = await serve(app);
  assert.equal((await fetch(`${s.base}/webhook?hub.mode=subscribe&hub.verify_token=vt&hub.challenge=abc`)).status, 200);
  assert.equal(await (await fetch(`${s.base}/webhook?hub.mode=subscribe&hub.verify_token=vt&hub.challenge=abc`)).text(), 'abc');
  assert.equal((await fetch(`${s.base}/webhook?hub.mode=subscribe&hub.verify_token=bad&hub.challenge=abc`)).status, 403);
  s.close();
});

test('rejects unsigned / badly signed webhook, accepts valid one and replies', async () => {
  const { app, sent } = metaApp(); const s = await serve(app);
  const raw = payload('wamid.1', 'منتجات');
  const post = (headers) => fetch(`${s.base}/webhook`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: raw });
  assert.equal((await post({})).status, 401);
  assert.equal((await post({ 'x-hub-signature-256': 'sha256=deadbeef' })).status, 401);
  await wait(); assert.equal(sent.length, 0);
  assert.equal((await post({ 'x-hub-signature-256': sign(raw) })).status, 200);
  await wait();
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, '201111111111');
  assert.match(sent[0].text, /منتجات/);
  s.close();
});

test('duplicate Meta delivery is processed once', async () => {
  const { app, sent } = metaApp(); const s = await serve(app);
  const raw = payload('wamid.dup', 'اطلب شاحن');
  for (let i = 0; i < 3; i++) await fetch(`${s.base}/webhook`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-hub-signature-256': sign(raw) }, body: raw });
  await wait();
  assert.equal(sent.length, 1);
  s.close();
});

test('order via webhook notifies the owner on WhatsApp; admin status update messages the customer', async () => {
  const { app, sent } = metaApp(); const s = await serve(app);
  const send = async (id, text) => { const raw = payload(id, text); await fetch(`${s.base}/webhook`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-hub-signature-256': sign(raw) }, body: raw }); await wait(); };
  await send('m1', 'اطلب شاحن'); await send('m2', 'اكد الطلب'); await send('m3', 'الجيزة - الدقي - شارع التحرير 5');
  assert.ok(sent.some((m) => m.to === '209999999999' && /طلب جديد #1/.test(m.text)));
  const H = { authorization: 'Bearer adm', 'content-type': 'application/json' };
  assert.equal((await fetch(`${s.base}/admin/orders`)).status, 401);
  assert.equal((await fetch(`${s.base}/admin/orders`, { headers: { authorization: 'Bearer wrong' } })).status, 401);
  const orders = await (await fetch(`${s.base}/admin/orders`, { headers: H })).json();
  assert.equal(orders.length, 1);
  assert.equal((await fetch(`${s.base}/admin/orders/1/status`, { method: 'POST', headers: H, body: JSON.stringify({ status: 'تم الشحن 🚚' }) })).status, 200);
  assert.ok(sent.some((m) => m.to === '201111111111' && /تم الشحن/.test(m.text)));
  assert.equal((await fetch(`${s.base}/admin/orders/1/status`, { method: 'POST', headers: H, body: JSON.stringify({ status: 'x' }) })).status, 400);
  assert.equal((await fetch(`${s.base}/admin/orders/99/status`, { method: 'POST', headers: H, body: JSON.stringify({ status: 'تم الشحن 🚚' }) })).status, 404);
  assert.equal((await fetch(`${s.base}/admin/products/3/stock`, { method: 'POST', headers: H, body: JSON.stringify({ stock: 7 }) })).status, 200);
  s.close();
});

test('admin is disabled when no ADMIN_TOKEN; mock mode ignores webhook; local chat endpoint works', async () => {
  const { app } = makeApp(); const s = await serve(app);
  assert.equal((await fetch(`${s.base}/admin/orders`, { headers: { authorization: 'Bearer ' } })).status, 401);
  assert.equal((await fetch(`${s.base}/webhook`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: payload('x', 'hi') })).status, 200);
  const r = await (await fetch(`${s.base}/demo/message`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ waId: 'z', text: 'منتجات' }) })).json();
  assert.match(r.replies[0], /ساعة ذكية/);
  assert.equal((await fetch(`${s.base}/health`)).status, 200);
  s.close();
});

test('meta mode refuses to start without credentials; signature helper', () => {
  assert.throws(() => assertProductionReady(loadConfig({ ADAPTER: 'meta' })), /WHATSAPP_APP_SECRET/);
  assert.doesNotThrow(() => assertProductionReady(loadConfig(metaEnv)));
  assert.equal(verifySignature(SECRET, Buffer.from('a'), sign('a')), true);
  assert.equal(verifySignature(SECRET, Buffer.from('a'), sign('b')), false);
  assert.deepEqual(parseWebhookPayload({ entry: [{ changes: [{ value: { statuses: [{}] } }] }] }), []);
});

test('static chat page is served', async () => {
  const { app } = makeApp(); const s = await serve(app);
  const r = await fetch(`${s.base}/demo.html`);
  assert.equal(r.status, 200);
  assert.match(await r.text(), /<html/i);
  s.close();
});
