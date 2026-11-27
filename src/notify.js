// Tells the merchant about new orders and customer-service requests.
// Always appends to a local log file; in meta mode also sends a WhatsApp message to OWNER_WAID.
import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export function createNotifier(config, sender) {
  return async function notify(text) {
    const line = `[${new Date().toISOString()}] ${text.replace(/\n/g, ' | ')}\n`;
    try { mkdirSync(dirname(config.notifyLog), { recursive: true }); appendFileSync(config.notifyLog, line); } catch {}
    if (sender && config.ownerWaId) {
      try { await sender.sendText(config.ownerWaId, text); } catch (e) { console.error('owner notify failed:', e.message); }
    }
  };
}
