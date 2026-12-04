# Forge Gym

Webes rendszer egy edzőteremnek. A tagok online vehetnek bérletet, foglalhatnak csoportos órára és rendelhetnek a webshopból. A recepción QR kóddal léptetik be őket. Az adminok kezelik a tagokat, órákat, rendeléseket és a kínálatot.

Node.js + Express backend, SQLite adatbázis, a frontend sima HTML/CSS/JS (nincs React vagy hasonló).

![Főoldal](docs/kepernyokepek/fooldal.png)

## Mit tud

Tagoknak:
- regisztráció, belépés, adatok és jelszó módosítása
- bérletvásárlás (havi, negyedéves, éves, 10 alkalmas, napijegy). Ha még van érvényes havi bérleted, az új a régi után indul, nem vész el nap
- webshop kosárral, kártyás (teszt) fizetés vagy fizetés átvételkor
- csoportos órák: órarend, helyfoglalás, lemondás (kezdés előtt 2 óráig)
- tagkártya QR kóddal a profil oldalon

Adminoknak:
- beléptetés QR kóddal (webkamerával), tagkóddal vagy e-maillel. Alkalmas bérletnél levon egy alkalmat, de egy nap csak egyszer
- órák kiírása, akár több hétre előre, résztvevők listája, óra lemondása
- tagok kezelése: admin jog, letiltás, bérlet kiadása készpénzes fizetéshez, bérlet visszavonása
- rendelések állapota (fizetve, összekészítve, átadva), lemondáskor a készlet visszakerül
- bérlettípusok és termékek szerkesztése
- áttekintés: bevétel és belépések az elmúlt 2 hétben, mai órák, fogyóban lévő termékek

| Órarend | Profil |
|---|---|
| ![Órarend](docs/kepernyokepek/orarend.png) | ![Profil](docs/kepernyokepek/profil.png) |

## Indítás

Node.js 18 vagy újabb kell hozzá: https://nodejs.org

```bash
git clone https://github.com/negyesdev/forge-gym.git
cd forge-gym
npm install
npm start
```

Utána böngészőben: http://localhost:3000

Windowson elég duplán kattintani a `start.bat`-ra. Első indításkor feltelepíti a csomagokat, elindítja a szervert és megnyitja a böngészőt.

## Adatbázis

SQLite, a repóban a `database` mappában van:

- `database/gym.db`: a kész adatbázis demó adatokkal (7 felhasználó, bérletek, rendelések, belépések, órák). Megnyitható pl. a [DB Browser for SQLite](https://sqlitebrowser.org/) programmal.
- `database/gym.sql`: ugyanez SQL-ben (CREATE TABLE + INSERT), betölthető vele egy üres adatbázisba: `sqlite3 uj.db < database/gym.sql`

Első indításkor a program átmásolja a `database/gym.db`-t a `data/gym.db`-be, és onnantól azt használja. Így a repóban lévő fájl tiszta marad, és bármikor vissza lehet állni rá (`npm run reset`).

Ha a demó adatok elavultak (pl. lejártak a bérletek), az `npm run db:build` újragenerálja mindkét fájlt a mai dátumhoz igazítva.

### Belépési adatok a kipróbáláshoz

| | E-mail | Jelszó |
|---|---|---|
| Admin | admin@forgegym.hu | admin123 |
| Tag | teszt@example.com | teszt123 |
| További tagok | pl. anna.kovacs@example.com | jelszo123 |

Teszt kártya: `4242 4242 4242 4242`, lejárat bármi a jövőben (pl. 12/29), CVC bármi (pl. 123). Valódi fizetés nincs, a kártyaszámból csak az utolsó 4 jegyet mentem el.

### Pendrive-ról

Olyan gépen is el lehet indítani, amire nincs Node telepítve:

1. Másold fel a projektet a pendrive-ra, és otthon futtasd le benne egyszer az `npm install`-t, hogy a `node_modules` is ott legyen (a bemutatón így nem kell net).
2. Töltsd le a Node.js Windows-os zip változatát (https://nodejs.org/en/download, *Windows Binary (.zip)*), és csomagold ki a projekt mappájába. A kicsomagolt mappát nevezd át `node`-ra (de a `start.bat` a `node-v...-win-x64` nevűt is megtalálja).
3. A bemutatón: dupla katt a `start.bat`-ra.

Azért működik, mert az SQLite adatbázis egyetlen fájl, és az `sql.js` csomagot használom, ami WebAssembly. A `better-sqlite3` natív modul, azt minden gépre újra kéne fordítani, ezért cseréltem le.

Ha a 3000-es port foglalt: parancssorban `set PORT=8080`, utána `start.bat`.

A QR-es beléptetésnél a böngésző csak `localhost`-on (vagy https-en) engedi a kamerát. Pendrive-os bemutatón ez pont így van.

### Parancsok

- `npm start`: szerver indítása
- `npm run dev`: újraindul, ha átírsz valamit
- `npm test`: API tesztek (külön teszt adatbázison futnak)
- `npm run reset`: a használt adatbázis törlése, következő indításkor újra a `database/gym.db`-ből indul
- `npm run db:build`: a `database/gym.db` és `gym.sql` újragenerálása friss demó adatokkal

### Környezeti változók

- `PORT`: alapból 3000
- `JWT_SECRET`: a tokenek kulcsa, élesben mindenképp át kell állítani
- `DB_FILE`: melyik adatbázisfájlt használja (alapból `data/gym.db`)

## Mappák

```
server.js              szerver indítása
database/              kész adatbázis (gym.db) és SQL dump (gym.sql)
src/
  db.js                adatbázis séma + demó adatok
  sqlite.js            sql.js köré írt kis réteg, fájlba mentéssel
  middleware/auth.js   JWT ellenőrzés
  services/passes.js   bérletes logika (érvényesség, hosszabbítás, beléptetés)
  routes/              API végpontok (auth, catalog, orders, classes, admin)
scripts/               reset-db.js, build-db.js
public/                frontend
tests/api.test.js      tesztek
docs/                  dokumentáció, képernyőképek
start.bat, start.sh    indítás
```

A részletes leírás (adatbázis, API, működés): [docs/DOKUMENTACIO.md](docs/DOKUMENTACIO.md)

## Szerző

Kovács Norbert

MIT licenc
