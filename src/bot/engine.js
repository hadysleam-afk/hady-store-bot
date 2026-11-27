import { formatProduct } from '../store/catalog.js';
import { aiAnswer } from './ai.js';

// Arabic conversation engine. Transactional steps (cart, stock, order) are deterministic.
// Open questions go to the optional LLM (src/bot/ai.js); without a key, a fixed help reply is used.

export function normalize(text) {
  return String(text || '')
    .trim()
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[؟?!.,،]+$/g, '');
}

const HELP = 'معلش، مش فاهم قصدك بالظبط 🤔\nاكتب "منتجات" عشان تشوف الكتالوج، أو "اطلب" + اسم المنتج عشان تطلب مباشرة، أو "خدمة العملاء".';

export function createBot({ config, catalog, store, notify = async () => {}, fetchImpl = fetch }) {
  const storeName = config.storeName;

  async function handleMessage(waId, rawText) {
    const s = store.getSession(waId);
    const raw = String(rawText || '');
    const text = normalize(raw);

    // --- checkout step 2: delivery address ---
    if (s.state === 'await_address') {
      if (/^(الغي|الغاء|لا|مش عايز)/.test(text)) { store.clearCart(s); return ['تمام، الغيت الطلب والسلة فاضية. اكتب "منتجات" لو حبيت تبدأ من جديد.']; }
      if (raw.trim().length < 10) return ['العنوان قصير، ابعتلي عنوان التوصيل بالتفصيل (المحافظة - المدينة - الشارع - رقم العمارة) 📍'];
      const r = store.placeOrder(s, raw.trim());
      if (r.error === 'empty') { s.state = 'idle'; store.saveSession(s); return ['السلة فاضية، مفيش طلب يتأكد.']; }
      if (r.error === 'stock') return [`للأسف ${r.product.name} المتاح منه ${r.product.stock} بس. عدّل الكمية: اكتب "اطلب ${r.product.name} ${r.product.stock}" (أو "الغي" لإلغاء الطلب).`];
      const o = r.order;
      await notify(`🛎️ طلب جديد #${o.orderNo}\nالعميل: ${waId}\n${o.items.map((i) => `${i.name} ×${i.qty}`).join('، ')}\nالإجمالي: ${o.total} ج.م\nالعنوان: ${o.address}`);
      return [`تم تأكيد طلبك بنجاح ✅\nرقم الطلب: #${o.orderNo}\nالإجمالي: ${o.total} ج.م (الدفع عند الاستلام)\nهيوصلك خلال 2-4 أيام على: ${o.address}\nشكراً لثقتك في ${storeName} 🌟`];
    }

    if (/^(السلام عليكم|سلام|اهلا|اهلين|هاي|hello|hi|صباح|مساء)(\s|$)/.test(text)) {
      return [`وعليكم السلام ورحمة الله 🌙\nأهلاً بيك في ${storeName}! أنا مساعدك الذكي، أقدر أساعدك في:\n\n1️⃣ تصفح المنتجات — اكتب "منتجات"\n2️⃣ الطلب — اكتب "اطلب" + اسم المنتج\n3️⃣ متابعة طلبك — اكتب "فين طلبي"\n4️⃣ خدمة العملاء — اكتب "خدمة العملاء"`];
    }

    if (/منتجات|كتالوج|عندكم ايه|بضاعه|المعروض/.test(text)) {
      return [`✨ منتجات ${storeName}:\n\n${catalog.all().map(formatProduct).join('\n\n')}\n\nللطلب اكتب مثلاً: اطلب ساعة ذكية`];
    }

    if (/فين طلبي|حاله الطلب|متابعه|طلبي وصل/.test(text)) {
      const o = store.latestOrderFor(waId);
      if (!o) return ['مفيش طلبات سابقة على الرقم ده. اكتب "منتجات" وابدأ طلب جديد 😊'];
      return [`📦 حالة طلبك #${o.orderNo}: ${o.status}\nالإجمالي: ${o.total} ج.م`];
    }

    if (/خدمه العملاء|حد يكلمني|موظف|شكوي/.test(text)) {
      store.addHandoff(waId, raw);
      await notify(`🙋 عميل محتاج خدمة العملاء\nالرقم: ${waId}\nآخر رسالة: ${raw}`);
      return ['حوالتك لموظف من فريقنا، هيرد عليك في أقرب وقت ⏱️'];
    }

    if (/الغي الطلب|فضي السله|امسح السله|الغاء/.test(text)) {
      store.clearCart(s);
      return ['تمام، السلة اتفضت 🗑️'];
    }

    if (/السله|سلتي|عربه التسوق/.test(text)) {
      return [`${store.formatCart(s)}${s.cart.length ? '\n\nللتأكيد اكتب "اكد الطلب"' : ''}`];
    }

    if (/اكد الطلب|تاكيد|اتمام|خلص الطلب/.test(text)) {
      if (s.cart.length === 0) return ['السلة فاضية 🙂 اكتب "منتجات" واختار اللي يعجبك.'];
      s.state = 'await_address';
      store.saveSession(s);
      return [`${store.formatCart(s)}\n\nتمام! ابعتلي عنوان التوصيل بالتفصيل (المحافظة - المدينة - الشارع) عشان أأكد الطلب 📍`];
    }

    const orderMatch = text.match(/(?:اطلب|عايز|محتاج|ضيف|اضف)\s+(.+)/);
    if (orderMatch) {
      const qtyMatch = orderMatch[1].match(/(\d+)\s*$/);
      const qty = qtyMatch ? Number(qtyMatch[1]) : 1;
      const query = qtyMatch ? orderMatch[1].replace(/\d+\s*$/, '').trim() : orderMatch[1];
      const p = catalog.find(query);
      if (p && qty >= 1 && qty <= 99) {
        if (p.stock <= 0) return [`للأسف ${p.name} نفد حالياً 😔 اكتب "منتجات" تشوف البدائل.`];
        const r = store.addToCart(s, p, qty);
        if (!r.ok) return [`المتاح من ${p.name} ${r.available > 0 ? `${r.available} قطعة بس` : 'مش كفاية'} 🙏`];
        return [`تمام ✅ ضفت ${p.name} ×${qty} للسلة\n\n${store.formatCart(s)}\n\nاكتب "اكد الطلب" للإتمام، أو "منتجات" تكمل تسوق.`];
      }
      if (!p) return [`مش لاقي "${orderMatch[1]}" في الكتالوج 🤔\nاكتب "منتجات" عشان تشوف المتاح.`];
      return ['الكمية لازم تكون من 1 لـ 99 🙂'];
    }

    const priceMatch = text.match(/بكام\s+(.+)/) || text.match(/سعر\s+(.+)/);
    if (priceMatch) {
      const p = catalog.find(priceMatch[1]);
      if (p) return [`💰 ${p.name}: ${p.price} ج.م${p.stock > 0 ? '' : ' (نفد حالياً)'}\n${p.desc}\n\nعايز تطلبه؟ اكتب: اطلب ${p.name}`];
    }

    const ai = await aiAnswer(config, catalog.all(), storeName, raw, fetchImpl);
    return [ai || HELP];
  }
  return { handleMessage };
}
