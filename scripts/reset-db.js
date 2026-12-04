// torli az adatbazist, kovetkezo inditaskor ujra letrejon a demo adatokkal
const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, '..', 'data', 'gym.db');
if (fs.existsSync(file)) {
  fs.unlinkSync(file);
  console.log('Adatbazis torolve, inditsd ujra a szervert.');
} else {
  console.log('Nincs mit torolni.');
}
