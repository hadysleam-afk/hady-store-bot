// Scripted demo conversation — run `npm run demo` (server must be up).
// Prints the exact flow used in the one-minute demo video.

const BASE = process.env.DEMO_URL || 'http://localhost:3000';
const waId = '2010' + Math.floor(10000000 + Math.random() * 89999999);

const script = [
  'السلام عليكم',
  'عندكم ايه؟',
  'بكام الساعة الذكية؟',
  'اطلب ساعة ذكية',
  'اطلب سماعات 2',
  'السلة',
  'اكد الطلب',
  'الشرقية - بلبيس - شارع الجمهورية 12',
  'فين طلبي؟',
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

for (const text of script) {
  console.log(`\n👤 العميل: ${text}`);
  const res = await fetch(`${BASE}/demo/message`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ waId, text }),
  });
  const { replies } = await res.json();
  for (const reply of replies) {
    await sleep(400);
    console.log(`🤖 المتجر: ${reply}`);
  }
  await sleep(500);
}
console.log('\n— نهاية الديمو —');
