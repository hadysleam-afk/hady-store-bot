import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadConfig } from '../src/config.js';
import { createApp } from '../src/app.js';

export function makeApp(env = {}, opts = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'wsa-'));
  const config = loadConfig({ DB_PATH: join(dir, 'test.db'), NOTIFY_LOG: join(dir, 'n.log'), PRODUCTS_FILE: 'data/products.json', ...env });
  return { ...createApp(config, opts), config, dir };
}
export async function say(bot, id, ...msgs) {
  let last;
  for (const m of msgs) last = (await bot.handleMessage(id, m)).join('\n');
  return last;
}
export async function serve(app) {
  const server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  return { base: `http://127.0.0.1:${server.address().port}`, close: () => server.close() };
}
