import { config, assertProductionReady } from './config.js';
import { createApp } from './app.js';

assertProductionReady(config);
const { app } = createApp(config);
app.listen(config.port, () => {
  console.log(`${config.storeName} assistant: http://localhost:${config.port} (adapter=${config.adapter})`);
  console.log(`Chat UI: http://localhost:${config.port}/demo.html`);
});
