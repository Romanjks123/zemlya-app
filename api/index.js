/**
 * api/index.js — точка входу безсерверної функції Vercel.
 * Усі запити /api/* перенаправляються сюди (див. vercel.json) і обробляються
 * тим самим REST API, що й локальний сервер. Статичні файли з public/ Vercel роздає сам.
 * База даних SQLite створюється в /tmp і заповнюється тестовими даними при холодному старті.
 */
'use strict';
const { openDb } = require('../server/db');
const { createServer } = require('../server/index');

const server = createServer(openDb());

module.exports = (req, res) => server.emit('request', req, res);
