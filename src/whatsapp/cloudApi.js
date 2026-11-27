// Meta WhatsApp Business Cloud API adapter (real sending) + webhook helpers.
// Needs: Meta app, WhatsApp number, token, phone number id, app secret (see README).
import { createHmac, timingSafeEqual } from 'node:crypto';

export function createCloudApiAdapter(config, fetchImpl = fetch) {
  const { token, phoneNumberId, graphVersion } = config.whatsapp;
  return {
    kind: 'meta',
    async sendText(waId, text) {
      if (!token || !phoneNumberId) throw new Error('WHATSAPP_TOKEN / WHATSAPP_PHONE_NUMBER_ID are not set.');
      const res = await fetchImpl(`https://graph.facebook.com/${graphVersion}/${phoneNumberId}/messages`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ messaging_product: 'whatsapp', to: waId, type: 'text', text: { body: text.slice(0, 4000) } }),
      });
      if (!res.ok) throw new Error(`Cloud API send failed: ${res.status} ${await res.text()}`);
    },
  };
}

// Verifies Meta's X-Hub-Signature-256 header against the raw request body.
export function verifySignature(appSecret, rawBody, header) {
  if (!appSecret || !header || !rawBody) return false;
  const expected = 'sha256=' + createHmac('sha256', appSecret).update(rawBody).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(String(header));
  return a.length === b.length && timingSafeEqual(a, b);
}

// Extracts inbound text messages from a Meta webhook payload.
export function parseWebhookPayload(body) {
  const out = [];
  for (const entry of body?.entry || []) {
    for (const change of entry.changes || []) {
      for (const msg of change.value?.messages || []) {
        if (msg.type === 'text' && msg.text?.body) out.push({ id: msg.id, waId: msg.from, text: msg.text.body });
      }
    }
  }
  return out;
}
