const express = require('express');
const { db } = require('../db');

const router = express.Router();

router.get('/pass-types', (req, res) => {
  res.json(db.prepare('SELECT * FROM pass_types WHERE active = 1 ORDER BY price').all());
});

router.get('/products', (req, res) => {
  const { category, q } = req.query;
  let sql = 'SELECT * FROM products WHERE active = 1';
  const params = [];
  if (category) {
    sql += ' AND category = ?';
    params.push(category);
  }
  if (q) {
    sql += ' AND (name LIKE ? OR description LIKE ?)';
    params.push(`%${q}%`, `%${q}%`);
  }
  sql += ' ORDER BY category, name';
  res.json(db.prepare(sql).all(...params));
});

router.get('/products/categories', (req, res) => {
  const rows = db.prepare('SELECT DISTINCT category FROM products WHERE active = 1 ORDER BY category').all();
  res.json(rows.map((r) => r.category));
});

module.exports = router;
