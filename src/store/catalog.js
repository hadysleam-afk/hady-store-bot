export function norm(s) {
  return String(s || '').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').toLowerCase();
}

export function createCatalog(db) {
  return {
    all: () => db.prepare('SELECT * FROM products ORDER BY id').all(),
    get: (id) => db.prepare('SELECT * FROM products WHERE id=?').get(id),
    find(query) {
      const q = norm(String(query).trim());
      const all = this.all();
      const byId = all.find((p) => String(p.id) === q);
      if (byId) return byId;
      const tokens = q.split(/\s+/).map((t) => t.replace(/^ال/, '')).filter(Boolean);
      return all.find((p) => tokens.length > 0 && tokens.every((t) => norm(p.name).includes(t))) || null;
    },
    setStock: (id, stock) => db.prepare('UPDATE products SET stock=? WHERE id=?').run(stock, id),
  };
}

export function formatProduct(p) {
  const stock = p.stock > 0 ? '' : ' (نفد)';
  return `${p.id}. ${p.name} — ${p.price} ج.م${stock}\n   ${p.desc}`;
}
