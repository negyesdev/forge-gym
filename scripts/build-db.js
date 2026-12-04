// ujrageneralja a database/gym.db-t (ures adatbazis + demo adatok) es a database/gym.sql dumpot
// futtatas: npm run db:build
const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, '..', 'database');
const dbFile = path.join(dir, 'gym.db');
const sqlFile = path.join(dir, 'gym.sql');

fs.mkdirSync(dir, { recursive: true });
if (fs.existsSync(dbFile)) fs.unlinkSync(dbFile);
process.env.DB_FILE = dbFile;

const { init, db } = require('../src/db');

function sqlValue(v) {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'number') return String(v);
  return "'" + String(v).replace(/'/g, "''") + "'";
}

(async () => {
  await init();
  db.save();

  const tables = db
    .prepare("SELECT name, sql FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY rowid")
    .all();

  let out = '-- Forge Gym adatbazis (SQLite)\n';
  out += `-- generalva: ${new Date().toLocaleString('hu-HU')}\n`;
  out += '-- betoltes: sqlite3 gym.db < gym.sql\n\n';
  out += 'PRAGMA foreign_keys = OFF;\nBEGIN TRANSACTION;\n\n';

  for (const t of tables) {
    out += `DROP TABLE IF EXISTS ${t.name};\n${t.sql};\n`;
    const rows = db.prepare(`SELECT * FROM ${t.name}`).all();
    for (const r of rows) {
      const cols = Object.keys(r);
      out += `INSERT INTO ${t.name} (${cols.join(', ')}) VALUES (${cols.map((c) => sqlValue(r[c])).join(', ')});\n`;
    }
    out += '\n';
  }
  out += 'COMMIT;\nPRAGMA foreign_keys = ON;\n';

  fs.writeFileSync(sqlFile, out);
  console.log('Kesz: database/gym.db es database/gym.sql');
  process.exit(0);
})();
