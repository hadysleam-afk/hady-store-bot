// Terminal chat with the bot, no server needed:  npm run chat
import readline from 'node:readline/promises';
import { config } from '../src/config.js';
import { createApp } from '../src/app.js';

const { bot } = createApp(config);
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
console.log('اكتب رسالتك (Ctrl+C للخروج)\n');
while (true) {
  const text = await rl.question('👤 ');
  for (const r of await bot.handleMessage('2010000CHAT', text)) console.log('🤖', r, '\n');
}
