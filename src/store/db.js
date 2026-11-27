// SQLite storage (built into Node 22+, no extra dependency). Data survives restarts.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export function openDb(path, productsFile) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`
    CREATE TABLE IF NOT EXISTS products (id INTEGER PRIMARY KEY, name TEXT NOT NULL, price INTEGER NOT NULL, stock INTEGER NOT NULL, desc TEXT DEFAULT '');
    CREATE TABLE IF NOT EXISTS sessions (wa_id TEXT PRIMARY KEY, state TEXT NOT NULL DEFAULT 'idle', cart TEXT NOT NULL DEFAULT '[]');
    CREATE TABLE IF NOT EXISTS orders (order_no INTEGER PRIMARY KEY AUTOINCREMENT, wa_id TEXT NOT NULL, address TEXT NOT NULL, items TEXT NOT NULL, total INTEGER NOT NULL, status TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS handoffs (id INTEGER PRIMARY KEY AUTOINCREMENT, wa_id TEXT NOT NULL, message TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS processed (msg_id TEXT PRIMARY KEY, at TEXT NOT NULL);
  `);
  // seed catalog from the merchant's products.json when the table is empty
  const n = db.prepare('SELECT COUNT(*) c FROM products').get().c;
  if (n === 0 && productsFile) {
    const list = JSON.parse(readFileSync(productsFile, 'utf8'));
    const ins = db.prepare('INSERT INTO products (id,name,price,stock,desc) VALUES (?,?,?,?,?)');
    for (const p of list) ins.run(p.id, p.name, p.price, p.stock, p.desc || '');
  }
  return db;
}
