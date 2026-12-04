// sql.js wrapper. Azert nem better-sqlite3, mert az nativ modul es pendriverol
// mas gepen nem indult el. Az API szandekosan hasonlit a better-sqlite3-ra.
const fs = require('fs');
const path = require('path');
const initSqlJs = require('sql.js');

class Statement {
  constructor(conn, sql) {
    this.conn = conn;
    this.sql = sql;
  }

  _withStmt(params, fn) {
    const stmt = this.conn.raw.prepare(this.sql);
    try {
      // sql.js nem eszi meg az undefined-ot es a boolean-t
      const values = params.map((v) => (v === undefined ? null : typeof v === 'boolean' ? Number(v) : v));
      if (values.length) stmt.bind(values);
      return fn(stmt);
    } finally {
      stmt.free();
    }
  }

  get(...params) {
    return this._withStmt(params, (s) => (s.step() ? s.getAsObject() : undefined));
  }

  all(...params) {
    return this._withStmt(params, (s) => {
      const rows = [];
      while (s.step()) rows.push(s.getAsObject());
      return rows;
    });
  }

  run(...params) {
    this._withStmt(params, (s) => s.step());
    const changes = this.conn.raw.getRowsModified();
    const lastInsertRowid = this.conn.raw.exec('SELECT last_insert_rowid() AS id')[0].values[0][0];
    this.conn.scheduleSave();
    return { changes, lastInsertRowid };
  }
}

class Connection {
  constructor(raw, file) {
    this.raw = raw;
    this.file = file;
    this.inTx = false;
    this.saveTimer = null;
  }

  prepare(sql) {
    return new Statement(this, sql);
  }

  exec(sql) {
    this.raw.exec(sql);
    this.scheduleSave();
  }

  transaction(fn) {
    return (...args) => {
      this.raw.exec('BEGIN');
      this.inTx = true;
      try {
        const result = fn(...args);
        this.raw.exec('COMMIT');
        return result;
      } catch (e) {
        this.raw.exec('ROLLBACK');
        throw e;
      } finally {
        this.inTx = false;
        this.scheduleSave();
      }
    };
  }

  // az sql.js memoriaban dolgozik, igy iras utan ki kell menteni fajlba.
  // 50ms-et var, hogy egy keresen beluli tobb iras egy mentes legyen
  scheduleSave() {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      if (this.inTx) return this.scheduleSave();
      this.saveNow();
    }, 50);
  }

  saveNow() {
    const data = Buffer.from(this.raw.export());
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, data);
    fs.renameSync(tmp, this.file);
    this.raw.exec('PRAGMA foreign_keys = ON'); // export utan ez visszaall alapra
  }
}

async function openDatabase(file) {
  const SQL = await initSqlJs();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const raw = fs.existsSync(file) ? new SQL.Database(fs.readFileSync(file)) : new SQL.Database();
  raw.exec('PRAGMA foreign_keys = ON');
  return new Connection(raw, file);
}

module.exports = { openDatabase };
