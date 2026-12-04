# Forge Gym dokumentáció

Készítette: Kovács Norbert

## Tartalom

1. [A projektről](#1-a-projektről)
2. [Mit kell tudnia](#2-mit-kell-tudnia)
3. [Technológiák](#3-technológiák)
4. [Felépítés](#4-felépítés)
5. [Adatbázis](#5-adatbázis)
6. [Hogyan működnek a szabályok](#6-hogyan-működnek-a-szabályok)
7. [API](#7-api)
8. [Biztonság](#8-biztonság)
9. [Frontend](#9-frontend)
10. [Használat](#10-használat)
11. [Tesztelés](#11-tesztelés)
12. [Amit még meg lehetne csinálni](#12-amit-még-meg-lehetne-csinálni)

---

## 1. A projektről

Egy edzőteremnek csináltam webes rendszert. Sok kisebb teremben még füzetben vagy Excelben vezetik, kinek meddig jó a bérlete, a recepciós kézzel keresi ki a tagot, a csoportos órákra pedig telefonon vagy Messengeren lehet jelentkezni. Ezt akartam egy helyre összerakni.

Három fajta felhasználó van:

- **vendég**: nincs belépve, nézheti a bérleteket, az órarendet és a webshopot, tehet a kosárba
- **tag**: regisztrált, tud vásárolni, órára foglalni, látja a bérleteit és a rendeléseit
- **admin**: a terem dolgozója, ő léptet be, ő kezeli a tagokat, órákat, rendeléseket, árakat

## 2. Mit kell tudnia

Ezeket tűztem ki magamnak, és mind meg is lett:

- regisztráció, belépés, saját adatok és jelszó módosítása
- bérletek listája, két fajta: időalapú (pl. havi, korlátlan belépés) és alkalmas (pl. 10 alkalom 60 napon belül)
- webshop kereséssel, kategóriákkal, készlettel
- közös kosár bérletnek és terméknek
- fizetés kártyával (szimulálva) vagy átvételkor
- vásárlás után a bérlet azonnal érvényes, és ha még van érvényes havi bérlete, az új a régi után indul
- minden tagnak egyedi tagkód és QR kód
- beléptetés QR kóddal, tagkóddal vagy e-maillel, alkalmas bérletnél alkalom levonás
- csoportos órák: órarend, foglalás, lemondás, létszámkorlát
- admin felület: tagok, órák, rendelések, bérlettípusok, termékek kezelése, statisztikák

Ami még fontos volt:

- **pendrive-ról is induljon**, telepítés nélkül, mert így tudom megmutatni bárhol
- telefonon is lehessen használni
- egy rendelés vagy teljesen lefusson, vagy egyáltalán ne (ne maradjon félkész rendelés, rossz készlettel)

## 3. Technológiák

- **Node.js + Express 5**: a backend. JavaScriptet használok mindkét oldalon, így nem kell két nyelv között váltogatni.
- **SQLite (sql.js)**: az adatbázis. Egy fájl, nem kell hozzá külön szerver.
- **bcryptjs**: jelszavak hash-elése.
- **jsonwebtoken**: belépés után a böngésző egy JWT tokent kap, azzal azonosítja magát.
- **qrcode**: a tagkártya QR kódját generálja (SVG-ben).
- **jsQR**: a beléptetésnél ez olvassa ki a QR kódot a webkamera képéből.
- **HTML, CSS, JavaScript**: a frontend, keretrendszer nélkül, mert látni akartam, hogyan működik a fetch meg a DOM kezelés React nélkül.
- **node:test**: a tesztekhez, ez benne van a Node-ban.

### Miért sql.js és nem better-sqlite3

Először `better-sqlite3`-mal csináltam, de az natív C++ modul, amit minden gépen újra kell fordítani. Ha otthon felrakom a csomagokat, egy másik gépen pendrive-ról nem biztos, hogy elindul. Az `sql.js` WebAssembly-ben fut, ezért bárhol megy.

Az `sql.js` viszont a memóriában tartja az adatbázist, magától nem ment fájlba. Ezért írtam köré egy kis réteget (`src/sqlite.js`):

- ugyanúgy lehet használni, mint a better-sqlite3-at (`prepare().get()`, `.all()`, `.run()`, `transaction()`), így a többi kódhoz nem kellett hozzányúlni
- minden írás után kimenti a fájlba, de 50 ms-et vár, hogy egy kérésen belül több írás egy mentés legyen
- előbb egy `.tmp` fájlba ment, és csak utána nevezi át, így ha mentés közben leáll a program, nem sérül meg az adatbázis

### Miért jsQR és nem BarcodeDetector

Van a böngészőkben beépített `BarcodeDetector`, de Windowson a Chrome nem támogatja, márpedig a recepciós gép valószínűleg Windows. A jsQR sima JavaScript, mindenhol megy.

## 4. Felépítés

Egy Express szerver adja ki a frontend fájljait és az API-t is (`/api/...`), így egy paranccsal elindul minden.

```mermaid
flowchart LR
    subgraph Böngésző
        UI[HTML oldalak<br/>app.js, admin.js]
        LS[(localStorage<br/>token, kosár)]
    end
    subgraph Szerver
        EX[Express]
        MW[auth middleware]
        R[routes]
        S[services/passes.js]
        DBL[sqlite.js]
    end
    F[(data/gym.db)]

    UI -- fetch /api --> EX
    UI <--> LS
    EX --> MW --> R --> S --> DBL
    R --> DBL
    DBL <--> F
```

```
server.js                 indítás, route-ok, hibakezelés
database/
  gym.db                  kész adatbázis demó adatokkal
  gym.sql                 ugyanez SQL-ben
scripts/
  build-db.js             a database mappa újragenerálása
  reset-db.js             a használt adatbázis törlése
src/
  db.js                   séma, demó adatok, tagkód generálás
  sqlite.js               sql.js réteg
  middleware/auth.js      requireAuth, optionalAuth, requireAdmin
  services/passes.js      bérlet állapot, kiadás, hosszabbítás, melyik bérlettel lépjen be
  routes/
    auth.js               regisztráció, belépés, profil, QR kód
    catalog.js            bérlettípusok, termékek (nyilvános)
    orders.js             rendelés, saját rendelések / bérletek / belépések
    classes.js            órarend, foglalás, lemondás
    admin.js              minden admin dolog
public/
  index, passes, classes, shop, cart, login, register, profile, admin (.html)
  css/style.css
  js/app.js               közös függvények
  js/admin.js             admin felület
  fonts/                  betűtípusok, hogy net nélkül is jól nézzen ki
tests/api.test.js
```

## 5. Adatbázis

```mermaid
erDiagram
    users ||--o{ orders : "lead"
    users ||--o{ user_passes : "van neki"
    users ||--o{ checkins : "belép"
    users ||--o{ class_bookings : "foglal"
    orders ||--|{ order_items : "tételei"
    orders ||--o{ user_passes : "ebből lett"
    pass_types ||--o{ user_passes : "típusa"
    pass_types ||--o{ order_items : "szerepel"
    products ||--o{ order_items : "szerepel"
    user_passes ||--o{ checkins : "ezzel lépett be"
    classes ||--o{ class_bookings : "foglalások"

    users {
        INTEGER id PK
        TEXT name
        TEXT email UK
        TEXT password_hash
        TEXT phone
        TEXT role "user vagy admin"
        TEXT member_code UK
        INTEGER active
        TEXT created_at
    }
    pass_types {
        INTEGER id PK
        TEXT name
        TEXT description
        TEXT kind "time vagy occasion"
        INTEGER duration_days
        INTEGER occasions
        INTEGER price
        INTEGER highlighted
        INTEGER active
    }
    products {
        INTEGER id PK
        TEXT name
        TEXT description
        TEXT category
        INTEGER price
        INTEGER stock
        INTEGER active
    }
    orders {
        INTEGER id PK
        INTEGER user_id FK
        INTEGER total
        TEXT status
        TEXT payment_method
        TEXT card_last4
        TEXT created_at
    }
    order_items {
        INTEGER id PK
        INTEGER order_id FK
        TEXT item_type "product vagy pass"
        INTEGER product_id FK
        INTEGER pass_type_id FK
        TEXT name
        INTEGER unit_price
        INTEGER quantity
    }
    user_passes {
        INTEGER id PK
        INTEGER user_id FK
        INTEGER pass_type_id FK
        INTEGER order_id FK
        TEXT name
        TEXT kind
        TEXT start_date
        TEXT end_date
        INTEGER remaining
        INTEGER revoked
    }
    checkins {
        INTEGER id PK
        INTEGER user_id FK
        INTEGER user_pass_id FK
        TEXT created_at
    }
    classes {
        INTEGER id PK
        TEXT title
        TEXT trainer
        TEXT room
        TEXT starts_at
        INTEGER duration_min
        INTEGER capacity
        INTEGER cancelled
    }
    class_bookings {
        INTEGER id PK
        INTEGER class_id FK
        INTEGER user_id FK
        TEXT created_at
    }
```

A táblák röviden:

- `users`: felhasználók. Az e-mail és a tagkód egyedi. `active = 0` azt jelenti, hogy le van tiltva.
- `pass_types`: a megvehető bérletek. `kind = 'time'` korlátlan belépés `duration_days` napig, `kind = 'occasion'` pedig `occasions` alkalom ennyi napon belül.
- `products`: webshop termékek, készlettel.
- `orders` és `order_items`: a rendelés és a tételei. A tételnél a nevet és az árat lemásolom vásárláskor, hogy ha később átírják a termék árát, a régi rendelésben a régi ár maradjon.
- `user_passes`: a tagok megvett bérletei, mettől meddig jók, alkalmasnál hány alkalom van még.
- `checkins`: ki mikor lépett be, melyik bérlettel.
- `classes` és `class_bookings`: csoportos órák és a foglalások. A `(class_id, user_id)` pár egyedi, így adatbázis szinten sem lehet kétszer foglalni ugyanarra.

Pár dolog, amin gondolkodtam:

- Az árak egész számok forintban. Forintnál nincs fillér, és így nincs kerekítési gond.
- Bérlettípust és terméket nem törlök, csak archiválom (`active = 0`), mert különben a régi rendelések hivatkozásai elromlanának.
- A dátumokat `YYYY-MM-DD` (órákat `YYYY-MM-DD HH:MM`) szövegként tárolom. Így sima szöveg összehasonlítással is jó sorrendbe kerülnek.
- `PRAGMA foreign_keys = ON`, mert az SQLite alapból nem ellenőrzi az idegen kulcsokat.

### A kész adatbázis

A repóban a `database` mappában ott van a kész adatbázis:

- `gym.db`: SQLite fájl, DB Browser for SQLite-tal meg lehet nyitni és nézni a táblákat
- `gym.sql`: ugyanez SQL szkriptként (táblák létrehozása + adatok)

Mindkettőt az `npm run db:build` (`scripts/build-db.js`) generálja: létrehoz egy üres adatbázist, lefuttatja a sémát és a demó adatokat, utána a táblákból `INSERT` utasításokat ír ki a `.sql` fájlba.

A program nem közvetlenül a `database/gym.db`-be ír. Első indításkor átmásolja a `data/gym.db`-be, és azt használja. Így a repóban lévő adatbázis nem változik minden futtatás után, és a `npm run reset` paranccsal vissza lehet állni rá.

### Demó adatok

Ha üres az adatbázis, a `seed()` feltölti: admin, 6 tag (bérletekkel, rendelésekkel, az elmúlt két hét belépéseivel, órafoglalásokkal), 6 bérlettípus, 8 termék, és a következő 3 hét órái egy heti órarend alapján. Az egyik tagnak (Balogh Zsófia) szándékosan lejárt a bérlete, így a beléptetésnél a „nincs érvényes bérlete” eset is kipróbálható.

Ha induláskor nincs egy jövőbeli óra sem (például egy régi adatbázisnál), a program a heti órarend alapján kiírja a következő 3 hetet, hogy az órarend ne legyen üres.

## 6. Hogyan működnek a szabályok

### Bérlet állapota

Nem tárolom, hanem mindig kiszámolom (`passStatus()`), így sosem lesz elavult:

| Állapot | Mikor |
|---|---|
| visszavonva | admin visszavonta vagy lemondták a rendelést |
| lejárt | elmúlt a záró dátum |
| elfogyott | alkalmas, és 0 alkalom maradt |
| később indul | még nem kezdődött el |
| aktív | minden más esetben |

### Hosszabbítás

Ha valakinek van még érvényes havi bérlete és vesz egy újat, az új nem aznap indul, hanem a régi lejárta utáni napon. Így előre meg lehet venni a következő hónapot, és nem vész el egy nap se. Alkalmas bérletnél ez nincs, az a vásárlás napján indul.

Például: a havi bérlet 12.04. és 01.02. között jó. Ha még decemberben vesz egy újat, az 01.03. és 02.01. között lesz jó.

### Beléptetés

1. Megkeresem a tagot tagkód vagy e-mail alapján. A QR kódban `FORGEGYM:FG-XXXXXXXX` van, az elejét levágom. Ha nincs ilyen tag: 404, ha le van tiltva: 403.
2. Kiválasztom, melyik bérletével lépjen be. Előbb az időalapút, mert abból nem fogy semmi. Ha csak alkalmas van, a leghamarabb lejárót, hogy az ne vesszen kárba.
3. Ha nincs használható bérlete: 402.
4. Alkalmas bérletnél levonok egy alkalmat, **de egy nap csak egyszer**. Ha valaki kimegy a kocsihoz és visszajön, ne fizessen kétszer.
5. Elmentem a belépést, és visszaadom, van-e aznap órája, hogy a recepciós szólni tudjon.

### Órafoglalás

- csak olyan órára lehet, ami még nem kezdődött el és nem marad el
- az óra napján érvényes bérlet kell (alkalmasnál maradjon még alkalom). A foglalás nem von le alkalmat, az a belépésnél történik
- ha betelt, nem lehet foglalni (409)
- lemondani kezdés előtt 2 óráig lehet. Ha az admin lemondja az órát, akkor bármikor
- az admin nem állíthatja a létszámot kevesebbre, mint ahányan már foglaltak
- új óra kiírásakor be lehet állítani, hogy a következő hetekre is ugyanakkor legyen (pl. minden kedden 18:00, 8 hétig)

### Rendelés

Az egész egy tranzakcióban fut:

1. ellenőrzöm a kártyát (Luhn algoritmus, lejárat, CVC)
2. tételenként megnézem, van-e ilyen termék/bérlet és van-e elég készlet
3. **az árat mindig az adatbázisból veszem**, nem attól, amit a böngésző küld, különben bárki átírhatná
4. létrehozom a rendelést, levonom a készletet, kiadom a bérleteket

Ha bármelyik lépés hibát dob, `ROLLBACK`, és nem változik semmi. Például ha a második termékből nincs elég, az első készlete sem csökken.

Még két szabály: bérletet csak kártyával lehet venni (mert rögtön érvényes kell legyen), és ha csak bérlet volt a rendelésben, az rögtön „teljesítve” lesz, mert nincs mit átvenni.

```mermaid
stateDiagram-v2
    [*] --> pending: fizetés átvételkor
    [*] --> paid: kártyával
    [*] --> completed: csak bérlet volt benne
    pending --> paid: kifizette
    paid --> ready: összekészítve
    paid --> completed: átadva
    ready --> completed: átadva
    pending --> cancelled
    paid --> cancelled
    ready --> cancelled
```

Lemondáskor a termékek visszamennek a készletbe, a rendeléshez tartozó bérletek pedig visszavonódnak.

## 7. API

Minden JSON. Hibánál `{ "error": "..." }` jön vissza a megfelelő státuszkóddal. A védett végpontoknál a tokent így kell küldeni:

```
Authorization: Bearer <token>
```

### Auth (`/api/auth`)

| | Útvonal | Ki hívhatja | Mit csinál |
|---|---|---|---|
| POST | `/register` | bárki | regisztráció (`name, email, password, phone?`) |
| POST | `/login` | bárki | belépés (`email, password`), tokent ad vissza |
| GET | `/me` | tag | saját adatok |
| PUT | `/me` | tag | név, telefon módosítása |
| PUT | `/password` | tag | jelszócsere (`currentPassword, newPassword`) |
| GET | `/me/qr` | tag | a tagkártya QR kódja SVG-ben |

### Nyilvános

| | Útvonal | Mit csinál |
|---|---|---|
| GET | `/api/pass-types` | bérlettípusok |
| GET | `/api/products?category=&q=` | termékek, szűrhető |
| GET | `/api/products/categories` | kategóriák |
| GET | `/api/classes?from=&days=` | órarend (ha be vagy lépve, jelzi, hova foglaltál) |

### Tag

| | Útvonal | Mit csinál |
|---|---|---|
| POST | `/api/orders` | rendelés leadása |
| GET | `/api/orders/my` | rendeléseim |
| GET | `/api/orders/my-passes` | bérleteim |
| GET | `/api/orders/my-checkins` | belépéseim |
| GET | `/api/classes/my` | következő foglalt óráim |
| POST | `/api/classes/:id/book` | foglalás |
| DELETE | `/api/classes/:id/book` | foglalás lemondása |

Rendelés példa:

```json
POST /api/orders
{
  "items": [
    { "type": "pass", "id": 3, "quantity": 1 },
    { "type": "product", "id": 1, "quantity": 2 }
  ],
  "payment": { "method": "card", "cardNumber": "4242 4242 4242 4242", "expiry": "12/29", "cvc": "123" }
}
```

Válasz: `201`, `{ "ok": true, "orderId": 7, "total": 40880 }`

### Admin (`/api/admin`)

| | Útvonal | Mit csinál |
|---|---|---|
| GET | `/stats` | számok az áttekintéshez |
| POST | `/checkin` | beléptetés (`code`: tagkód, e-mail vagy QR tartalom) |
| GET | `/checkins` | utolsó 100 belépés |
| GET | `/users?q=` | tagok keresése |
| GET | `/users/:id` | egy tag minden adata |
| PUT | `/users/:id` | név, telefon, szerep, letiltás |
| POST | `/users/:id/passes` | bérlet kiadása recepción |
| DELETE | `/passes/:id` | bérlet visszavonása |
| GET, POST | `/classes` | órák listája / új óra (`repeatWeeks`-szel ismételhető) |
| PUT | `/classes/:id` | óra módosítása, lemondása |
| GET | `/classes/:id/bookings` | ki foglalt az órára |
| GET, POST | `/pass-types` | bérlettípusok / új |
| PUT, DELETE | `/pass-types/:id` | módosítás / archiválás |
| GET, POST | `/products` | termékek / új |
| PUT, DELETE | `/products/:id` | módosítás / archiválás |
| GET | `/orders?status=` | rendelések |
| PUT | `/orders/:id/status` | állapot átállítása |

### Státuszkódok, amiket használok

- `200`, `201`: rendben / létrehozva
- `400`: rossz adat, rossz kártya, nincs elég készlet
- `401`: nincs belépve, lejárt a token, vagy letiltották
- `402`: nincs érvényes bérlet (beléptetés, foglalás)
- `403`: nem admin
- `404`: nincs ilyen
- `409`: már létezik (e-mail, foglalás) vagy betelt az óra
- `500`: váratlan hiba

## 8. Biztonság

- A jelszavakat bcrypt-tel hash-elem, sima szövegként sehol nincsenek meg.
- A token 7 napig jó, de minden kérésnél újra lekérem a felhasználót az adatbázisból. Így ha az admin letilt valakit vagy elveszi az admin jogát, az rögtön érvényes, nem csak amikor lejár a token.
- Az admin oldalt a frontend is elrejti, de a lényeg a szerveren van (`requireAdmin`), közvetlen API hívással sem lehet megkerülni.
- Minden SQL lekérdezés paraméteres (`?`), felhasználótól jött szöveget sosem rakok bele az SQL-be (SQL injection ellen).
- A frontenden minden adatbázisból jövő szöveget escape-elek (`esc()`), mielőtt HTML-be kerül (XSS ellen).
- A végösszeget a szerver számolja.
- A kártyaszámot nem mentem, csak az utolsó 4 jegyét.
- Belépés után a `?next=` csak saját oldalra irányíthat, más oldalra nem.
- Az admin nem tudja saját magát letiltani vagy lefokozni, így nem zárhatja ki magát.

A `JWT_SECRET` alapértéke csak fejlesztéshez jó, élesben környezeti változóban kell megadni.

## 9. Frontend

Minden oldal külön HTML fájl. A közös dolgok a `public/js/app.js`-ben vannak:

- `App.api()`: fetch hívás, hozzárakja a tokent, hibánál a szerver magyar hibaüzenetével dob hibát
- `App.requireLogin()`: ha nincs belépve, átdob a login oldalra
- kosár a `localStorage`-ben, így belépés után is megmarad
- `App.toast()`: felugró üzenet
- `App.icon()`: saját SVG ikonok (súlyzó, bicikli, QR stb.), hogy ne kelljen ikon könyvtár
- formázás: `ft()` forint, `fdate()` dátum, `esc()` HTML escape

A menü attól függ, ki van belépve: vendégnél „Belépés”, tagnál „Profilom”, adminnál plusz „Admin”.

A dizájn sötét, narancs kiemeléssel. A betűtípusokat (Archivo Black, Inter) bemásoltam a projektbe, így pendrive-ról, net nélkül is ugyanúgy néz ki. Telefonon hamburger menü lesz, és minden egy oszlopba rendeződik.

## 10. Használat

Az indítás a [README](../README.md)-ben van.

### Vendégként és tagként

A webshopban kategóriára lehet szűrni és keresni. Ha valami elfogyott, nem lehet kosárba tenni.

![Webshop](kepernyokepek/webshop.png)

Fizetni csak belépve lehet. Ha nem vagy belépve, átdob a login oldalra, utána vissza a kosárhoz, a kosár megmarad. Bérletnél csak kártyás fizetés választható. Teszteléshez a kártyaszám `4242 4242 4242 4242`.

![Kosár](kepernyokepek/kosar.png)

Az **Órarend** oldalon a mai naptól 7 nap látszik. Óratípusra szűrni is lehet. A „Foglalok” gomb csak akkor működik, ha az óra napján van érvényes bérleted. A foglalt órák ki vannak emelve, és ott lehet lemondani is.

![Órarend](kepernyokepek/orarend.png)

A **Profil** oldalon van a tagkártya a QR kóddal. Ezt kell a recepción felmutatni. Mellette látszik, hogy ma be tudsz-e jönni, a következő óráid, a bérleteid, rendeléseid és belépéseid.

![Profil](kepernyokepek/profil.png)

### Adminként

- **Áttekintés**: tagok száma, aktív bérletek, mai belépések, havi bevétel, grafikonok, mai órák, fogyóban lévő termékek
- **Beléptetés**: „QR beolvasás” gomb, a kamerába kell tartani a tag telefonját. Vagy be lehet írni a tagkódot vagy e-mailt (egy USB-s vonalkódolvasó is jó, az is csak „begépeli” a kódot). Zöld: mehet, piros: nem, és kiírja, miért.
- **Órák**: a következő 14 nap órái napokra bontva, új óra kiírása (ismétléssel), szerkesztés, lemondás, résztvevők listája
- **Tagok**: keresés, admin jog, letiltás, bérlet kiadása, ha valaki a recepción fizetett, bérlet visszavonása
- **Rendelések**: állapot szerinti szűrés, gombokkal lehet léptetni (kifizette, összekészítve, átadva), vagy lemondani
- **Bérlettípusok, Termékek**: új felvétele, szerkesztés, archiválás

![Beléptetés](kepernyokepek/admin-belepetes.png)

![Admin áttekintés](kepernyokepek/admin-attekintes.png)

## 11. Tesztelés

### Automatikus tesztek

A `tests/api.test.js`-ben vannak, `npm test`-tel futnak. A teszt külön porton (3999) és egy ideiglenes adatbázissal indítja el a szervert, így a rendes adatokhoz nem nyúl.

| # | Mit nézek | Mit várok |
|---|---|---|
| 1 | regisztráció, ugyanaz az e-mail még egyszer, rossz jelszó, jó jelszó | 201, 409, 401, 200, a tagkód `FG-XXXXXXXX` formájú |
| 2 | védett végpont token nélkül | 401 |
| 3 | sima tag az admin API-n | 403 |
| 4 | rossz kártyaszám | 400 |
| 5 | bérlet fizetés átvételkor | 400 |
| 6 | sikeres vásárlás | csökken a készlet, létrejön a 10 alkalmas bérlet |
| 7 | az egyik termékből nincs elég | 400, és a másik termék készlete sem változik |
| 8 | két havi bérlet | a második az első utáni napon indul |
| 9 | belépés, ha van havi és alkalmas is | a havit használja, alkalom nem fogy |
| 10 | belépés nem létező kóddal | 404 |
| 11 | rendelés lemondása | visszamegy a készlet, a bérlet visszavonva |
| 12 | admin letiltaná magát | 400 |
| 13 | órafoglalás bérlet nélkül, bérlettel, még egyszer, lemondás | 402, 201, 409, 200 |
| 14 | 1 fős órára ketten foglalnak | a második 409, „betelt” |
| 15 | óra kiírása +3 hét ismétléssel | 4 óra jön létre, hetente |
| 16 | beléptetés a QR kód tartalmával | 200 |

Mind a 16 átmegy.

### Kézzel tesztelve

| Mit | Hogyan | Eredmény |
|---|---|---|
| vásárlás belépés nélkül | kosár, megrendelés | login oldalra dob, utána vissza a kosárhoz, a kosár megvan |
| több, mint ami raktáron van | sokszor kattintok a Kosárba gombra | „nincs több készleten” üzenet |
| bérlet + átvételkori fizetés | bérlet a kosárban | ki van szürkítve, figyelmeztetés |
| kétszer belép egy nap | alkalmas bérlettel kétszer | csak 1 alkalom fogy, kiírja, miért |
| QR beolvasás | profilban lévő QR kódot a webkamerába tartom | beolvassa és belépteti |
| letiltott tag | admin letiltja | nem tud belépni, ha be volt lépve, kidobja |
| tag az /admin oldalon | beírom a címet | visszadob a főoldalra, az API 403 |
| telefon | 390 px széles ablak | hamburger menü, egy oszlop |
| újraindítás | leállítom és elindítom | minden adat megmaradt |
| pendrive | másik mappába másolom és onnan indítom | elindul, az adatbázis ott jön létre |

## 12. Amit még meg lehetne csinálni

- igazi online fizetés (Barion vagy Stripe)
- e-mail értesítések: visszaigazolás, „lejár a bérleted”, elfelejtett jelszó
- várólista a betelt órákra
- termékképek feltöltése
- személyi edzők, időpontfoglalással
- statisztikák exportja Excelbe
- ha nagyon sok tag lenne, MySQL-re vagy PostgreSQL-re váltás (az SQL-ek nagy része változtatás nélkül átvihető)
