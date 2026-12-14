/**
 * router.js — мінімальний маршрутизатор HTTP у стилі Express
 * (методи get/post/del, параметри шляху «:id», JSON-тіло запиту).
 * Написаний на вбудованому модулі node:http, щоб застосунок запускався без npm install.
 */
'use strict';

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

class Router {
  constructor() { this.routes = []; }

  /** Реєструє маршрут: шаблон «/api/ads/:id» перетворюється на регулярний вираз. */
  add(method, pattern, ...handlers) {
    const keys = [];
    const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '/?$');
    this.routes.push({ method, re, keys, handlers });
  }
  get(p, ...h) { this.add('GET', p, ...h); }
  post(p, ...h) { this.add('POST', p, ...h); }
  del(p, ...h) { this.add('DELETE', p, ...h); }

  /** Знаходить маршрут і послідовно викликає обробники (middleware → контролер). */
  async handle(req, res) {
    const url = new URL(req.url, 'http://localhost');
    for (const r of this.routes) {
      if (r.method !== req.method) continue;
      const m = url.pathname.match(r.re);
      if (!m) continue;
      req.params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
      req.query = Object.fromEntries(url.searchParams);
      // defineProperty, а не присвоєння: на Vercel req.body може бути геттером платформи
      Object.defineProperty(req, 'body', { value: await readJson(req), writable: true, configurable: true });
      try {
        let result;
        for (const h of r.handlers) result = await h(req, res);
        sendJson(res, 200, result ?? { ok: true });
      } catch (e) {
        const status = e.status || 500;
        if (status === 500) console.error(e);
        sendJson(res, status, { error: e.message || 'Внутрішня помилка сервера' });
      }
      return true;
    }
    return false;
  }
}

/** Читає та розбирає JSON-тіло запиту (обмеження 1 МБ). */
function readJson(req) {
  return new Promise((resolve, reject) => {
    if (req.method === 'GET') return resolve({});
    // На Vercel тіло запиту вже прочитане платформою і доступне як req.body
    if (process.env.VERCEL) {
      let b; try { b = req.body; } catch { b = undefined; }
      if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = {}; } }
      return resolve(b && typeof b === 'object' ? b : {});
    }
    let data = '';
    req.on('data', (c) => { data += c; if (data.length > 1e6) { req.destroy(); reject(new HttpError(413, 'Завеликий запит')); } });
    req.on('end', () => { try { resolve(data ? JSON.parse(data) : {}); } catch { resolve({}); } });
  });
}

function sendJson(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(obj));
}

module.exports = { Router, HttpError, sendJson };
