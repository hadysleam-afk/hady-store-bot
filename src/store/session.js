// Sessions (cart + conversation state) and orders, stored in SQLite.
export const ORDER_STATUSES = ['تم الاستلام ✅ — جاري التجهيز', 'تم الشحن 🚚', 'تم التسليم 🎉', 'ملغي ❌'];

export function createStore(db, catalog) {
  const load = (waId) => {
    let r = db.prepare('SELECT * FROM sessions WHERE wa_id=?').get(waId);
    if (!r) {
      db.prepare('INSERT INTO sessions (wa_id) VALUES (?)').run(waId);
      r = { wa_id: waId, state: 'idle', cart: '[]' };
    }
    return { waId, state: r.state, cart: JSON.parse(r.cart) }; // cart: [{id,qty}]
  };
  const save = (s) => db.prepare('UPDATE sessions SET state=?, cart=? WHERE wa_id=?').run(s.state, JSON.stringify(s.cart), s.waId);

  const lines = (s) => s.cart.map((l) => ({ p: catalog.get(l.id), qty: l.qty })).filter((l) => l.p);
  const total = (s) => lines(s).reduce((sum, l) => sum + l.p.price * l.qty, 0);

  return {
    getSession: load,
    saveSession: save,
    // returns {ok:true} or {ok:false, available}
    addToCart(s, product, qty = 1) {
      const line = s.cart.find((l) => l.id === product.id);
      const want = (line ? line.qty : 0) + qty;
      if (want > product.stock) return { ok: false, available: product.stock - (line ? line.qty : 0) };
      if (line) line.qty = want; else s.cart.push({ id: product.id, qty });
      save(s);
      return { ok: true };
    },
    clearCart(s) { s.cart = []; s.state = 'idle'; save(s); },
    cartTotal: total,
    formatCart(s) {
      const ls = lines(s);
      if (ls.length === 0) return 'السلة فاضية.';
      return `🛒 سلتك:\n${ls.map((l) => `• ${l.p.name} ×${l.qty} = ${l.p.price * l.qty} ج.م`).join('\n')}\nالإجمالي: ${total(s)} ج.م`;
    },
    // atomic: re-checks stock, decrements it, creates the order
    placeOrder(s, address) {
      const ls = lines(s);
      if (ls.length === 0) return { error: 'empty' };
      db.exec('BEGIN IMMEDIATE');
      try {
        for (const l of ls) {
          const fresh = catalog.get(l.p.id);
          if (fresh.stock < l.qty) { db.exec('ROLLBACK'); return { error: 'stock', product: fresh }; }
        }
        for (const l of ls) catalog.setStock(l.p.id, catalog.get(l.p.id).stock - l.qty);
        const items = ls.map((l) => ({ id: l.p.id, name: l.p.name, qty: l.qty, price: l.p.price }));
        const t = total(s);
        const info = db.prepare('INSERT INTO orders (wa_id,address,items,total,status,created_at) VALUES (?,?,?,?,?,?)')
          .run(s.waId, address, JSON.stringify(items), t, ORDER_STATUSES[0], new Date().toISOString());
        db.exec('COMMIT');
        s.cart = []; s.state = 'idle'; save(s);
        return { order: { orderNo: Number(info.lastInsertRowid), address, items, total: t, status: ORDER_STATUSES[0] } };
      } catch (e) { db.exec('ROLLBACK'); throw e; }
    },
    latestOrderFor(waId) {
      const r = db.prepare('SELECT * FROM orders WHERE wa_id=? ORDER BY order_no DESC LIMIT 1').get(waId);
      return r ? { orderNo: r.order_no, status: r.status, total: r.total } : null;
    },
    getOrder: (no) => db.prepare('SELECT * FROM orders WHERE order_no=?').get(no),
    listOrders: () => db.prepare('SELECT * FROM orders ORDER BY order_no DESC').all(),
    setOrderStatus(no, status) { return db.prepare('UPDATE orders SET status=? WHERE order_no=?').run(status, no).changes > 0; },
    addHandoff: (waId, message) => db.prepare('INSERT INTO handoffs (wa_id,message,created_at) VALUES (?,?,?)').run(waId, message, new Date().toISOString()),
    // webhook retry dedupe: true if first time seen
    markProcessed(id) { return db.prepare('INSERT OR IGNORE INTO processed (msg_id,at) VALUES (?,?)').run(id, new Date().toISOString()).changes === 1; },
  };
}
