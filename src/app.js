import express from 'express';
import { timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createBot } from './bot/engine.js';
import { openDb } from './store/db.js';
import { createCatalog } from './store/catalog.js';
import { createStore, ORDER_STATUSES } from './store/session.js';
import { createNotifier } from './notify.js';
import { createCloudApiAdapter, parseWebhookPayload, verifySignature } from './whatsapp/cloudApi.js';

// createApp builds everything from a config object so tests can inject a temp DB and fake fetch.
export function createApp(config, { fetchImpl = fetch, sender } = {}) {
  const db = openDb(config.dbPath, config.productsFile);
  const catalog = createCatalog(db);
  const store = createStore(db, catalog);
  const real = config.adapter === 'meta' ? (sender || createCloudApiAdapter(config, fetchImpl)) : null;
  const notify = createNotifier(config, real);
  const bot = createBot({ config, catalog, store, notify, fetchImpl });

  const app = express();
  app.use(express.json({ limit: '200kb', verify: (req, _res, buf) => { req.rawBody = buf; } }));
  app.use(express.static(fileURLToPath(new URL('../public', import.meta.url))));

  app.get('/health', (_req, res) => res.json({ ok: true, adapter: config.adapter }));

  // Local chat endpoint (powers the demo phone page and `npm run chat`). Replies come back in the response.
  app.post('/demo/message', async (req, res) => {
    const { waId = '201000000000', text = '' } = req.body || {};
    res.json({ waId, replies: await bot.handleMessage(String(waId), String(text)) });
  });

  // Meta webhook verification handshake
  app.get('/webhook', (req, res) => {
    const ok = config.whatsapp.verifyToken && req.query['hub.mode'] === 'subscribe' && req.query['hub.verify_token'] === config.whatsapp.verifyToken;
    return ok ? res.status(200).send(req.query['hub.challenge']) : res.sendStatus(403);
  });

  // Inbound WhatsApp messages
  app.post('/webhook', async (req, res) => {
    if (config.adapter !== 'meta') return res.sendStatus(200);
    if (!verifySignature(config.whatsapp.appSecret, req.rawBody, req.get('x-hub-signature-256'))) return res.sendStatus(401);
    res.sendStatus(200); // ack fast; Meta retries otherwise
    for (const { id, waId, text } of parseWebhookPayload(req.body)) {
      try {
        if (id && !store.markProcessed(id)) continue; // duplicate delivery
        for (const reply of await bot.handleMessage(waId, text)) await real.sendText(waId, reply);
      } catch (e) { console.error('webhook message failed:', e.message); }
    }
  });

  // Merchant admin API (needs ADMIN_TOKEN): list orders, update status, update stock.
  const admin = (req, res, next) => {
    const given = Buffer.from(String(req.get('authorization') || '').replace(/^Bearer /, ''));
    const want = Buffer.from(config.adminToken || '');
    if (!want.length || given.length !== want.length || !timingSafeEqual(given, want)) return res.sendStatus(401);
    next();
  };
  app.get('/admin/orders', admin, (_req, res) => res.json(store.listOrders().map((o) => ({ ...o, items: JSON.parse(o.items) }))));
  app.post('/admin/orders/:no/status', admin, async (req, res) => {
    const status = req.body?.status;
    if (!ORDER_STATUSES.includes(status)) return res.status(400).json({ error: 'status must be one of', allowed: ORDER_STATUSES });
    const order = store.getOrder(Number(req.params.no));
    if (!order || !store.setOrderStatus(order.order_no, status)) return res.sendStatus(404);
    if (real) { try { await real.sendText(order.wa_id, `📦 تحديث طلبك #${order.order_no}: ${status}`); } catch (e) { console.error(e.message); } }
    res.json({ ok: true });
  });
  app.post('/admin/products/:id/stock', admin, (req, res) => {
    const stock = Number(req.body?.stock);
    if (!Number.isInteger(stock) || stock < 0 || !catalog.get(Number(req.params.id))) return res.sendStatus(400);
    catalog.setStock(Number(req.params.id), stock);
    res.json({ ok: true });
  });

  app.get('/', (_req, res) => res.redirect('/demo.html'));
  return { app, bot, store, catalog, db };
}
