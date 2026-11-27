// Records the one-minute 16:9 demo video of the WhatsApp store assistant demo page.
// Starts the server, drives the chat with Puppeteer, captures frames, assembles MP4 with ffmpeg.

import { spawn, execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer';

const FRAMES = '/tmp/demo-frames';
const OUT = '/downloads/whatsapp-store-assistant-demo.mp4';
const FPS = 10;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

fs.rmSync(FRAMES, { recursive: true, force: true });
fs.mkdirSync(FRAMES, { recursive: true });

// --- start server ---
const server = spawn('node', ['src/server.js'], { env: { ...process.env, PORT: '3000' }, stdio: 'ignore' });
await sleep(1500);

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none', '--lang=ar'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720 });
await page.goto('http://localhost:3000/demo.html', { waitUntil: 'networkidle0' });

// Clear the auto-greeting so the video shows the full exchange from the first salam.
await page.evaluate(() => { document.getElementById('chat').innerHTML = ''; });

// --- frame capture loop ---
let frameNo = 0;
let capturing = true;
const captureLoop = (async () => {
  while (capturing) {
    const buf = await page.screenshot({ type: 'jpeg', quality: 85 });
    fs.writeFileSync(path.join(FRAMES, `f${String(frameNo++).padStart(5, '0')}.jpg`), buf);
    await sleep(1000 / FPS);
  }
})();

const script = [
  ['السلام عليكم', 3.5],
  ['عندكم ايه؟', 5.0],
  ['بكام الساعة الذكية؟', 4.0],
  ['اطلب ساعة ذكية', 4.0],
  ['اطلب سماعات 2', 3.5],
  ['السلة', 3.0],
  ['اكد الطلب', 4.0],
  ['الشرقية - بلبيس - شارع الجمهورية 12', 5.0],
  ['فين طلبي؟', 4.0],
];

await sleep(2500); // opening beat on empty chat + badge

for (const [text, readSecs] of script) {
  await page.type('#input', text, { delay: 45 });
  await sleep(900);
  await page.keyboard.press('Enter');
  // wait for replies: page typing indicator hides when done
  await page.waitForFunction(
    () => document.getElementById('typing').style.display === 'none',
    { timeout: 15000 },
  ).catch(() => {});
  await sleep(readSecs * 1000);
}

// --- end card ---
await page.evaluate(() => {
  const card = document.createElement('div');
  card.style.cssText = 'position:fixed;inset:0;background:rgba(11,20,26,.96);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;z-index:99;color:#e9edef;font-size:30px;text-align:center;padding:20px;';
  card.innerHTML = '<div style="font-size:44px">🛍️🤖</div><div>محتاج بوت زي ده لمتجرك؟ كلّمني 📩</div><div style="font-size:15px;color:#8696a0">بوت واتساب بالعربي: يرد على عملائك، يعرض منتجاتك، وياخد الطلبات</div>';
  document.body.appendChild(card);
});
await sleep(6000);

capturing = false;
await captureLoop;
await browser.close();
server.kill();

// --- assemble ---
execSync(
  `ffmpeg -y -framerate ${FPS} -i ${FRAMES}/f%05d.jpg -vf "scale=1280:720" -c:v libx264 -pix_fmt yuv420p -r 30 -movflags +faststart "${OUT}"`,
  { stdio: 'inherit' },
);
const dur = execSync(`ffprobe -v error -show_entries format=duration -of csv=p=0 "${OUT}"`).toString().trim();
console.log(`DONE frames=${frameNo} duration=${dur}s -> ${OUT}`);
