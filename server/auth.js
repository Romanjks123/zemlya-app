/**
 * auth.js — хешування паролів та робота з токенами сесій.
 * Паролі зберігаються лише у вигляді хешу PBKDF2-SHA512 із «сіллю».
 */
'use strict';
const crypto = require('node:crypto');

/** Обчислює хеш пароля; якщо сіль не передано — генерує нову. */
function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.pbkdf2Sync(password, salt, 100000, 64, 'sha512').toString('hex');
  return { hash, salt };
}

/** Перевіряє пароль, порівнюючи хеші за сталий час (захист від timing-атак). */
function verifyPassword(password, hash, salt) {
  const h = hashPassword(password, salt).hash;
  return crypto.timingSafeEqual(Buffer.from(h, 'hex'), Buffer.from(hash, 'hex'));
}

/** Генерує випадковий токен сесії (зберігається в таблиці sessions). */
const newToken = () => crypto.randomBytes(24).toString('hex');

/**
 * Підписані токени без стану — для безсерверного розгортання (Vercel), де запити
 * можуть обслуговувати різні екземпляри функції без спільної бази сесій.
 * Формат: <id користувача>.<час закінчення>.<HMAC-SHA256>
 */
const SECRET = process.env.SESSION_SECRET || 'zemlya-demo-secret-change-me';
const TTL_MS = 7 * 24 * 3600 * 1000;
const hmac = (s) => crypto.createHmac('sha256', SECRET).update(s).digest('hex');
function signToken(userId) {
  const body = `${userId}.${Date.now() + TTL_MS}`;
  return `${body}.${hmac(body)}`;
}
/** Повертає id користувача або null, якщо підпис невірний чи строк минув. */
function verifyToken(token) {
  const m = /^(\d+)\.(\d+)\.([0-9a-f]{64})$/.exec(token || '');
  if (!m) return null;
  const expected = hmac(`${m[1]}.${m[2]}`);
  if (!crypto.timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(m[3], 'hex'))) return null;
  return +m[2] > Date.now() ? +m[1] : null;
}

module.exports = { hashPassword, verifyPassword, newToken, signToken, verifyToken };
