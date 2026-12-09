// All settings come from environment variables (see .env.example).
// Node 22 loads a .env file with: node --env-file=.env src/server.js  (npm run start:env)
export function loadConfig(env = process.env) {
  return {
    port: Number(env.PORT || 3000),
    // mock = local simulation (no WhatsApp account). meta = real Meta Cloud API.
    adapter: env.ADAPTER || 'mock',
    whatsapp: {
      verifyToken: env.WHATSAPP_VERIFY_TOKEN || '',
      token: env.WHATSAPP_TOKEN || '',
      phoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID || '',
      appSecret: env.WHATSAPP_APP_SECRET || '',
      graphVersion: env.GRAPH_API_VERSION || 'v21.0',
    },
    storeName: env.STORE_NAME || 'معرض هادي سليم',
    dbPath: env.DB_PATH || 'data/store.db',
    productsFile: env.PRODUCTS_FILE || 'data/products.json',
    ownerWaId: env.OWNER_WAID || '',        // merchant's WhatsApp number (digits, with country code)
    adminToken: env.ADMIN_TOKEN || '',      // protects /admin/* endpoints
    notifyLog: env.NOTIFY_LOG || 'data/notifications.log',
    ai: {
      apiKey: env.OPENAI_API_KEY || '',
      model: env.AI_MODEL || 'gpt-4o-mini',
      baseUrl: env.AI_BASE_URL || 'https://api.openai.com/v1',
    },
  };
}
export const config = loadConfig();

export function assertProductionReady(c) {
  if (c.adapter !== 'meta') return;
  const missing = [];
  if (!c.whatsapp.token) missing.push('WHATSAPP_TOKEN');
  if (!c.whatsapp.phoneNumberId) missing.push('WHATSAPP_PHONE_NUMBER_ID');
  if (!c.whatsapp.appSecret) missing.push('WHATSAPP_APP_SECRET');
  if (!c.whatsapp.verifyToken) missing.push('WHATSAPP_VERIFY_TOKEN');
  if (missing.length) throw new Error('ADAPTER=meta needs: ' + missing.join(', '));
}
