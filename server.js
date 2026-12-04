const path = require('path');
const express = require('express');
const { init, db, DB_FILE } = require('./src/db');

const PORT = process.env.PORT || 3000;

async function main() {
  await init();

  const app = express();
  app.use(express.json());

  app.use('/api/auth', require('./src/routes/auth'));
  app.use('/api/orders', require('./src/routes/orders'));
  app.use('/api/classes', require('./src/routes/classes'));
  app.use('/api/admin', require('./src/routes/admin'));
  app.use('/api', require('./src/routes/catalog'));
  app.use('/api', (req, res) => res.status(404).json({ error: 'Nincs ilyen végpont.' }));

  app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'] }));
  // QR olvaso a beleptetes oldalhoz, egyenesen a node_modules-bol
  app.get('/vendor/jsQR.js', (req, res) => res.sendFile(require.resolve('jsqr/dist/jsQR.js')));

  app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Hibás JSON.' });
    console.error(err);
    res.status(500).json({ error: 'Szerverhiba, próbáld újra.' });
  });

  app.listen(PORT, () => {
    console.log(`\n  Forge Gym fut: http://localhost:${PORT}`);
    console.log(`  Adatbazis: ${DB_FILE}`);
    console.log('  Leallitas: Ctrl + C\n');
  });
}

// leallitaskor meg kimentjuk az adatbazist
for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    try {
      db.save();
    } catch {}
    process.exit(0);
  });
}

main().catch((e) => {
  console.error('Nem sikerult elinditani a szervert:', e);
  process.exit(1);
});
