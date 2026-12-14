/**
 * db.js — робота з базою даних SQLite.
 * Використовується вбудований модуль node:sqlite (Node.js 22.5+),
 * тому для запуску не потрібно встановлювати сторонні пакети.
 */
'use strict';
const path = require('node:path');
const fs = require('node:fs');
const { DatabaseSync } = require('node:sqlite');
const { hashPassword } = require('./auth');

// На Vercel файлова система лише для читання, крім каталогу /tmp (тимчасового)
const DB_FILE = process.env.DB_FILE || (process.env.VERCEL ? '/tmp/zemlya.db' : path.join(__dirname, '..', 'data', 'zemlya.db'));

/** Схема бази даних: відповідає діаграмі класів (розділ 2.2.2). */
const SCHEMA = `
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS users (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  pib         TEXT NOT NULL,
  email       TEXT NOT NULL UNIQUE,
  phone       TEXT,
  pass_hash   TEXT NOT NULL,
  salt        TEXT NOT NULL,
  role        TEXT NOT NULL CHECK (role IN ('buyer','seller','manager','notary','admin')),
  blocked     INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS sessions (
  token       TEXT PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id),
  created_at  TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS parcels (
  cad_num      TEXT PRIMARY KEY,               -- кадастровий номер XXXXXXXXXX:XX:XXX:XXXX
  area         REAL NOT NULL CHECK (area > 0), -- площа, га
  address      TEXT NOT NULL,
  region       TEXT NOT NULL,
  purpose      TEXT NOT NULL,                  -- цільове призначення
  norm_value   REAL NOT NULL DEFAULT 0,        -- нормативна грошова оцінка, грн
  restrictions TEXT NOT NULL DEFAULT '',       -- обмеження у використанні
  owner_id     INTEGER REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS ads (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  cad_num     TEXT NOT NULL REFERENCES parcels(cad_num),
  seller_id   INTEGER NOT NULL REFERENCES users(id),
  price       REAL NOT NULL CHECK (price > 0),
  description TEXT NOT NULL DEFAULT '',
  status      TEXT NOT NULL DEFAULT 'Активне',  -- Активне | Знято | Продано
  created_at  TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS requests (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  ad_id         INTEGER NOT NULL REFERENCES ads(id),
  buyer_id      INTEGER NOT NULL REFERENCES users(id),
  offered_price REAL,
  status        TEXT NOT NULL DEFAULT 'Нова',  -- Нова | Погоджена | Відхилена | Скасована
  created_at    TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS deals (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id     INTEGER NOT NULL UNIQUE REFERENCES requests(id),
  manager_id     INTEGER NOT NULL REFERENCES users(id),
  notary_id      INTEGER REFERENCES users(id),
  contract_no    TEXT NOT NULL,
  amount         REAL NOT NULL,
  status         TEXT NOT NULL DEFAULT 'Оформлення договору',
  payment_status TEXT NOT NULL DEFAULT 'Очікує оплати',
  docs_status    TEXT NOT NULL DEFAULT 'Збір довідок',
  extract_no     TEXT,
  created_at     TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  closed_at      TEXT
);
CREATE TABLE IF NOT EXISTS payments (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  deal_id    INTEGER NOT NULL REFERENCES deals(id),
  amount     REAL NOT NULL,
  status     TEXT NOT NULL,
  tx_id      TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS audit (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id   INTEGER,
  action    TEXT NOT NULL,
  details   TEXT,
  ts        TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE INDEX IF NOT EXISTS idx_ads_status ON ads(status);
CREATE INDEX IF NOT EXISTS idx_requests_ad ON requests(ad_id);
`;

/** Тестові дані для контрольного прикладу. Пароль усіх користувачів: 12345678 */
function seed(db) {
  const n = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
  if (n > 0) return;
  const addUser = db.prepare('INSERT INTO users (pib,email,phone,pass_hash,salt,role) VALUES (?,?,?,?,?,?)');
  const users = [
    ['Іваненко Олег Петрович', 'buyer@zemlya.ua', '+380671112233', 'buyer'],
    ['Коваль Марія Іванівна', 'seller@zemlya.ua', '+380502223344', 'seller'],
    ['Мельник Андрій Васильович', 'manager@zemlya.ua', '+380633334455', 'manager'],
    ['Бойко Наталія Степанівна', 'notary@zemlya.ua', '+380974445566', 'notary'],
    ['Адміністратор системи', 'admin@zemlya.ua', '+380325556677', 'admin'],
    ['Шевчук Ігор Романович', 'seller2@zemlya.ua', '+380681237788', 'seller'],
  ];
  for (const [pib, email, phone, role] of users) {
    const { hash, salt } = hashPassword('12345678');
    addUser.run(pib, email, phone, hash, salt, role);
  }
  const addParcel = db.prepare('INSERT INTO parcels (cad_num,area,address,region,purpose,norm_value,restrictions,owner_id) VALUES (?,?,?,?,?,?,?,?)');
  const addAd = db.prepare('INSERT INTO ads (cad_num,seller_id,price,description,created_at) VALUES (?,?,?,?,?)');
  const parcels = [
    ['4610136800:03:001:0012', 0.10, 'с. Сокільники, вул. Колодязна, 14', 'Львівська', 'Житлова забудова', 412000, '', 2, 1350000, 'Рівна ділянка, світло й газ поруч, 15 хв до Львова.', '2026-11-02 10:15:00'],
    ['4623681200:01:004:0158', 0.12, 'с. Зимна Вода, вул. Яворівська, 3', 'Львівська', 'Житлова забудова', 455000, '', 2, 1620000, 'Під забудову, асфальтований під\'їзд, комунікації на межі.', '2026-11-05 12:40:00'],
    ['4624885600:05:000:0321', 2.40, 'с. Борщовичі, урочище «Лани»', 'Львівська', 'Сільське господарство', 98000, '', 6, 720000, 'Рілля, чорнозем, поруч асфальтована дорога.', '2026-11-08 09:05:00'],
    ['4610100000:12:003:0045', 0.06, 'м. Винники, вул. Галицька, 8', 'Львівська', 'Садівництво', 120000, 'Охоронна зона ЛЕП 10 кВ', 6, 480000, 'Садова ділянка в обжитому масиві, сусіди поруч.', '2026-11-12 16:20:00'],
    ['4621255800:02:001:0777', 0.35, 'смт Брюховичі, вул. Лісна, 21', 'Львівська', 'Комерційне використання', 1250000, '', 2, 3900000, 'Під готельно-ресторанний комплекс, поруч ліс.', '2026-11-20 11:00:00'],
    ['2610600000:04:002:0089', 0.15, 'м. Яремче, вул. Свободи, 140', 'Івано-Франківська', 'Житлова забудова', 380000, '', 6, 1150000, 'Вид на гори, 300 м до центру.', '2026-11-25 14:30:00'],
  ];
  for (const p of parcels) {
    addParcel.run(p[0], p[1], p[2], p[3], p[4], p[5], p[6], p[7]);
    addAd.run(p[0], p[7], p[8], p[9], p[10]);
  }
  db.prepare("INSERT INTO audit (user_id,action,details) VALUES (5,'Ініціалізація','Створено тестові дані')").run();
}

/** Відкриває (або створює) базу даних і повертає з'єднання. */
function openDb(file = DB_FILE) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(SCHEMA);
  seed(db);
  return db;
}

module.exports = { openDb };
