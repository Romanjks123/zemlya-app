/**
 * index.js — точка входу серверної частини «ЗемляОблік».
 * Запуск: node server/index.js  (потрібен Node.js 22.5 або новіший)
 * Після запуску відкрийте http://localhost:3000
 */
'use strict';
const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs');
const { openDb } = require('./db');
const { buildRoutes } = require('./routes');
const { sendJson } = require('./router');

const PORT = +process.env.PORT || 3000;
const PUBLIC = path.join(__dirname, '..', 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };

function createServer(db = openDb()) {
  const router = buildRoutes(db);
  return http.createServer(async (req, res) => {
    try {
      if (req.url.startsWith('/api/')) {
        if (!(await router.handle(req, res))) sendJson(res, 404, { error: 'Маршрут не знайдено' });
        return;
      }
      // Статичні файли клієнтської частини (React-збірка); інші шляхи → index.html (SPA)
      let file = path.normalize(path.join(PUBLIC, decodeURIComponent(req.url.split('?')[0])));
      if (!file.startsWith(PUBLIC) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(PUBLIC, 'index.html');
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    } catch (e) {
      console.error(e);
      sendJson(res, 500, { error: 'Внутрішня помилка сервера' });
    }
  });
}

if (require.main === module) {
  createServer().listen(PORT, () => console.log(`ЗемляОблік запущено: http://localhost:${PORT}`));
}

module.exports = { createServer };
