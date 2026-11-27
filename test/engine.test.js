import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeApp, say } from './helpers.js';

test('greeting, catalog and price', async () => {
  const { bot } = makeApp();
  assert.match(await say(bot, 'u1', 'السلام عليكم'), /أهلاً بيك/);
  assert.match(await say(bot, 'u1', 'عندكم ايه؟'), /ساعة ذكية X9/);
  assert.match(await say(bot, 'u1', 'بكام الساعة الذكية؟'), /1450/);
  assert.match(await say(bot, 'u1', 'بكام شاحن'), /380/);
});

test('arabic-indic digits and ta2keed work', async () => {
  const { bot } = makeApp();
  assert.match(await say(bot, 'u2', 'اطلب سماعات ٢'), /×2/);
  assert.match(await say(bot, 'u2', 'تأكيد'), /ابعتلي عنوان/);
});

test('full order flow persists, empties cart, decrements stock, notifies merchant', async () => {
  const { bot, store, catalog, config } = makeApp();
  await say(bot, 'u3', 'اطلب ساعة ذكية', 'اطلب سماعات 2');
  assert.match(await say(bot, 'u3', 'السلة'), /الإجمالي: 2750/);
  await say(bot, 'u3', 'اكد الطلب');
  assert.match(await say(bot, 'u3', 'قصير'), /العنوان قصير/);
  const done = await say(bot, 'u3', 'الشرقية - بلبيس - شارع الجمهورية 12');
  assert.match(done, /رقم الطلب: #1/);
  assert.match(done, /2750/);
  assert.equal(catalog.get(1).stock, 11);
  assert.equal(catalog.get(2).stock, 28);
  assert.match(await say(bot, 'u3', 'السلة'), /فاضية/);
  assert.match(await say(bot, 'u3', 'فين طلبي'), /#1.*جاري التجهيز/s);
  assert.match(readFileSync(config.notifyLog, 'utf8'), /طلب جديد #1/);
  assert.equal(store.listOrders().length, 1);
});

test('state survives a restart (same DB file)', async () => {
  const a = makeApp();
  await say(a.bot, 'u4', 'اطلب كيبورد');
  const { createApp } = await import('../src/app.js');
  const b = createApp(a.config);
  assert.match(await say(b.bot, 'u4', 'السلة'), /كيبورد ميكانيكي RGB ×1/);
});

test('stock limits: too many, out of stock, race at checkout', async () => {
  const { bot, catalog } = makeApp();
  assert.match(await say(bot, 'u5', 'اطلب كيبورد 20'), /المتاح/);
  catalog.setStock(5, 0);
  assert.match(await say(bot, 'u5', 'اطلب كيبورد'), /نفد/);
  await say(bot, 'u6', 'اطلب شاحن 3', 'اكد الطلب');
  catalog.setStock(3, 1); // someone else bought meanwhile
  assert.match(await say(bot, 'u6', 'القاهرة - مدينة نصر - شارع 9 عمارة 4'), /المتاح منه 1/);
  assert.equal(catalog.get(3).stock, 1);
});

test('unknown product, bad quantity, cancel, empty checkout', async () => {
  const { bot } = makeApp();
  assert.match(await say(bot, 'u7', 'اطلب طيارة'), /مش لاقي/);
  assert.match(await say(bot, 'u7', 'اطلب شاحن 500'), /من 1 لـ 99/);
  assert.match(await say(bot, 'u7', 'اكد الطلب'), /فاضية/);
  await say(bot, 'u7', 'اطلب شاحن');
  assert.match(await say(bot, 'u7', 'فضي السلة'), /اتفضت/);
  await say(bot, 'u7', 'اطلب شاحن', 'اكد الطلب');
  assert.match(await say(bot, 'u7', 'الغي'), /الغيت/);
});

test('human handoff is stored and notified', async () => {
  const { bot, db, config } = makeApp();
  assert.match(await say(bot, 'u8', 'عايز موظف'), /حوالتك/);
  assert.equal(db.prepare('SELECT COUNT(*) c FROM handoffs').get().c, 1);
  assert.match(readFileSync(config.notifyLog, 'utf8'), /خدمة العملاء/);
});

test('sessions are isolated per customer', async () => {
  const { bot } = makeApp();
  await say(bot, 'a', 'اطلب شاحن');
  assert.match(await say(bot, 'b', 'السلة'), /فاضية/);
});

test('unknown text: fixed help without AI key; LLM answer with key; LLM failure falls back', async () => {
  const { bot } = makeApp();
  assert.match(await say(bot, 'u9', 'هل عندكم فرع في اسكندرية'), /مش فاهم/);
  let seen;
  const fetchOk = async (url, init) => { seen = { url, body: JSON.parse(init.body), auth: init.headers.Authorization };
    return { ok: true, json: async () => ({ choices: [{ message: { content: 'ايوه عندنا شحن لكل المحافظات' } }] }) }; };
  const ai = makeApp({ OPENAI_API_KEY: 'k' }, { fetchImpl: fetchOk });
  assert.match(await say(ai.bot, 'u9', 'بتشحنوا اسكندرية؟'), /شحن لكل المحافظات/);
  assert.equal(seen.auth, 'Bearer k');
  assert.match(seen.body.messages[0].content, /ساعة ذكية X9/);
  const bad = makeApp({ OPENAI_API_KEY: 'k' }, { fetchImpl: async () => { throw new Error('net'); } });
  assert.match(await say(bad.bot, 'u9', 'بتشحنوا اسكندرية؟'), /مش فاهم/);
});

test('AI is not consulted for transactional messages', async () => {
  let calls = 0;
  const ai = makeApp({ OPENAI_API_KEY: 'k' }, { fetchImpl: async () => { calls++; return { ok: false }; } });
  await say(ai.bot, 'u', 'اطلب شاحن', 'السلة', 'منتجات');
  assert.equal(calls, 0);
});
