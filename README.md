# مساعد متجر على واتساب (WhatsApp Store Assistant)

بوت واتساب بالعربي لمتجر: يعرض المنتجات والأسعار، ياخد الطلب (سلة، مخزون، عنوان)، يتابع حالة الطلب، ويحوّل للموظف. بيشتغل **محلياً على جهازك من غير أي حساب**، ولما تحب توصله بواتساب حقيقي بتضيف بيانات Meta في `.env`.

## تشغيل على جهازك (محلي، من غير حسابات)

محتاج Node.js 22.5 أو أحدث.

```bash
npm install
npm start                # http://localhost:3000  (شات بشكل واتساب)
npm run chat             # أو شات في التيرمنال من غير سيرفر
npm run demo             # محادثة سكريبت جاهزة (والسيرفر شغال)
npm test                 # الاختبارات (16 اختبار)
```

البيانات بتتخزن في `data/store.db` (SQLite) وبتفضل بعد إعادة التشغيل. إشعارات الطلبات الجديدة وطلبات خدمة العملاء بتتسجل في `data/notifications.log`.

## منتجاتك

عدّل `data/products.json` (id, name, price, stock, desc) **قبل أول تشغيل**. لو غيّرت بعد كده امسح `data/store.db` أو عدّل المخزون من لوحة التاجر.

## لوحة التاجر (API)

حط `ADMIN_TOKEN` في `.env` وبعدين:

```bash
curl -H "Authorization: Bearer $ADMIN_TOKEN" localhost:3000/admin/orders
curl -XPOST -H "Authorization: Bearer $ADMIN_TOKEN" -H 'content-type: application/json' \
  -d '{"status":"تم الشحن 🚚"}' localhost:3000/admin/orders/1/status      # بيبعت للعميل رسالة في وضع meta
curl -XPOST -H "Authorization: Bearer $ADMIN_TOKEN" -H 'content-type: application/json' \
  -d '{"stock":20}' localhost:3000/admin/products/1/stock
```

## واتساب حقيقي (Meta Cloud API)

1. حساب Meta for Developers + تطبيق Business + رقم واتساب (رقم الاختبار المجاني بيرسل بس لأرقام بتضيفها).
2. انسخ `.env.example` إلى `.env` وحط `ADAPTER=meta` و`WHATSAPP_TOKEN` و`WHATSAPP_PHONE_NUMBER_ID` و`WHATSAPP_APP_SECRET` و`WHATSAPP_VERIFY_TOKEN` (و`OWNER_WAID` لإشعارات الطلبات).
3. `npm run start:env` — السيرفر بيرفض يشتغل في وضع meta لو أي واحد ناقص.
4. افتح نفق عام للسيرفر (مثلاً `cloudflared tunnel --url http://localhost:3000` أو ngrok).
5. في Meta ← WhatsApp ← Configuration: Callback URL = `https://<النفق>/webhook` و Verify token = نفس `WHATSAPP_VERIFY_TOKEN`، واشترك في `messages`.

الـ webhook بيتحقق من توقيع `X-Hub-Signature-256` وبيتجاهل الرسايل المكررة. ملحوظة: الرد على عميل بدأ المحادثة بيشتغل خلال 24 ساعة من رسالته؛ بعدها Meta بتطلب قوالب رسايل معتمدة (غير مدعومة هنا).

## ذكاء اصطناعي (اختياري)

لو حطيت `OPENAI_API_KEY` (أو أي endpoint متوافق عبر `AI_BASE_URL`) الأسئلة المفتوحة (مثلاً "بتشحنوا اسكندرية؟") بيرد عليها موديل بالاعتماد على الكتالوج بس. الطلبات والسلة والمخزون بتفضل بقواعد ثابتة ومش بيلمسها الموديل. من غير مفتاح بيرد برسالة مساعدة ثابتة.

## إيه اللي حقيقي وإيه المحدود

| الجزء | الحالة |
|---|---|
| محرك المحادثة العربي (تحيات، منتجات، أسعار، سلة، مخزون، عنوان، تتبع، تحويل لموظف) | حقيقي ومختبر |
| تخزين الطلبات والسلة والمخزون | حقيقي (SQLite) |
| ربط واتساب (Meta) | الكود مكتمل ومختبر بمحاكاة payloads Meta وتوقيعها؛ **لم يُجرَّب على حساب Meta حقيقي** |
| ذكاء اصطناعي للأسئلة المفتوحة | الكود مختبر بـ API وهمي؛ **لم يُجرَّب على مفتاح حقيقي** |
| الدفع | عند الاستلام فقط، مفيش دفع أونلاين |
| حالة الطلب | بيغيّرها التاجر من لوحة التاجر |
| لوحة تحكم بواجهة | مفيش (API فقط) |

الديمو على يوتيوب كان محاكاة للشات؛ النسخة دي هي الشغالة فعلياً.

## هيكل المشروع

```
src/app.js               Express: webhook + admin + شات محلي
src/server.js            تشغيل السيرفر
src/bot/engine.js        محرك المحادثة
src/bot/ai.js            ذكاء اصطناعي اختياري
src/store/               SQLite: كتالوج، سلة، طلبات، مخزون
src/whatsapp/cloudApi.js Meta: إرسال + توقيع + parsing
src/notify.js            إشعارات التاجر
data/products.json       منتجاتك
test/                    16 اختبار
```
