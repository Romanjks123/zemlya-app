/**
 * routes.js — REST API системи «ЗемляОблік».
 * Тут зосереджена бізнес-логіка (роль «КонтролерУгод» з діаграми класів):
 * оголошення, заявки, угоди купівлі-продажу, звіти й адміністрування.
 */
'use strict';
const { Router, HttpError } = require('./router');
const { verifyPassword, hashPassword, newToken, signToken, verifyToken } = require('./auth');

/** На Vercel (змінна VERCEL) сесії не зберігаються в БД — використовуються підписані токени. */
const STATELESS = !!process.env.VERCEL || process.env.STATELESS_SESSIONS === '1';
const { DzkAdapter, BankAdapter, DrrpAdapter } = require('./adapters');

const PURPOSES = ['Житлова забудова', 'Сільське господарство', 'Садівництво', 'Комерційне використання'];
const ROLES = ['buyer', 'seller', 'manager', 'notary', 'admin'];

function buildRoutes(db) {
  const r = new Router();
  const one = (sql, ...a) => db.prepare(sql).get(...a);
  const all = (sql, ...a) => db.prepare(sql).all(...a);
  const run = (sql, ...a) => db.prepare(sql).run(...a);
  const log = (uid, action, details = '') => run('INSERT INTO audit (user_id,action,details) VALUES (?,?,?)', uid ?? null, action, details);

  // ---------- middleware автентифікації та авторизації ----------
  /** Визначає користувача за заголовком Authorization: Bearer <token>. */
  const auth = (req) => {
    const t = (req.headers.authorization || '').replace('Bearer ', '');
    const u = !t ? null : STATELESS
      ? (verifyToken(t) && one('SELECT * FROM users WHERE id=?', verifyToken(t)))
      : one('SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=?', t);
    if (!u) throw new HttpError(401, 'Потрібно увійти в систему');
    if (u.blocked) throw new HttpError(403, 'Обліковий запис заблоковано');
    req.user = u;
  };
  /** Дозволяє доступ лише вказаним ролям. */
  const role = (...roles) => (req) => {
    if (!roles.includes(req.user.role)) throw new HttpError(403, 'Недостатньо прав для цієї дії');
  };
  /** Видає токен сесії: запис у таблиці sessions або підписаний токен (STATELESS). */
  const issueToken = (uid) => {
    if (STATELESS) return signToken(uid);
    const token = newToken();
    run('INSERT INTO sessions (token,user_id) VALUES (?,?)', token, uid);
    return token;
  };
  const publicUser = (u) => ({ id: u.id, pib: u.pib, email: u.email, phone: u.phone, role: u.role, blocked: !!u.blocked });
  const need = (cond, msg, status = 400) => { if (!cond) throw new HttpError(status, msg); };

  // ---------- UC: реєстрація, вхід, вихід ----------
  r.post('/api/auth/register', (req) => {
    const { pib, email, phone, password, role: rl } = req.body;
    need(pib && pib.trim().length >= 5, 'Вкажіть ПІБ');
    need(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email || ''), 'Невірний email');
    need((password || '').length >= 8, 'Пароль має містити щонайменше 8 символів');
    need(['buyer', 'seller'].includes(rl), 'Під час реєстрації можна обрати роль «Покупець» або «Продавець»');
    need(!one('SELECT id FROM users WHERE email=?', email), 'Користувач з таким email уже існує', 409);
    const { hash, salt } = hashPassword(password);
    const id = run('INSERT INTO users (pib,email,phone,pass_hash,salt,role) VALUES (?,?,?,?,?,?)', pib.trim(), email, phone || '', hash, salt, rl).lastInsertRowid;
    log(id, 'Реєстрація', email);
    const token = issueToken(id);
    return { token, user: publicUser(one('SELECT * FROM users WHERE id=?', id)) };
  });

  r.post('/api/auth/login', (req) => {
    const { email, password } = req.body;
    const u = one('SELECT * FROM users WHERE email=?', email || '');
    need(u && verifyPassword(password || '', u.pass_hash, u.salt), 'Невірний email або пароль', 401);
    need(!u.blocked, 'Обліковий запис заблоковано', 403);
    const token = issueToken(u.id);
    log(u.id, 'Вхід', email);
    return { token, user: publicUser(u) };
  });

  r.post('/api/auth/logout', auth, (req) => {
    if (!STATELESS) run('DELETE FROM sessions WHERE token=?', req.headers.authorization.replace('Bearer ', ''));
    return { ok: true };
  });
  r.get('/api/me', auth, (req) => publicUser(req.user));

  // ---------- UC: пошук і перегляд ділянок (доступно без входу) ----------
  const AD_SELECT = `SELECT a.*, p.area, p.address, p.region, p.purpose, p.norm_value, p.restrictions,
      u.pib AS seller_pib, u.phone AS seller_phone, ROUND(a.price / p.area) AS price_per_ha
    FROM ads a JOIN parcels p ON p.cad_num=a.cad_num JOIN users u ON u.id=a.seller_id`;

  r.get('/api/meta', () => ({ purposes: PURPOSES, regions: all('SELECT DISTINCT region FROM parcels ORDER BY region').map((x) => x.region) }));

  r.get('/api/ads', (req) => {
    const q = req.query; const where = ["a.status='Активне'"]; const args = [];
    if (q.q) { where.push('(p.address LIKE ? OR a.cad_num LIKE ? OR a.description LIKE ?)'); args.push(`%${q.q}%`, `%${q.q}%`, `%${q.q}%`); }
    if (q.purpose) { where.push('p.purpose=?'); args.push(q.purpose); }
    if (q.region) { where.push('p.region=?'); args.push(q.region); }
    if (q.minArea) { where.push('p.area>=?'); args.push(+q.minArea); }
    if (q.maxArea) { where.push('p.area<=?'); args.push(+q.maxArea); }
    if (q.maxPrice) { where.push('a.price<=?'); args.push(+q.maxPrice); }
    const order = { price: 'a.price ASC', area: 'p.area DESC', new: 'a.created_at DESC' }[q.sort] || 'a.created_at DESC';
    return all(`${AD_SELECT} WHERE ${where.join(' AND ')} ORDER BY ${order}`, ...args);
  });

  r.get('/api/ads/:id', (req) => {
    const ad = one(`${AD_SELECT} WHERE a.id=?`, +req.params.id);
    need(ad, 'Оголошення не знайдено', 404);
    return ad;
  });

  // ---------- UC: подати оголошення (продавець) ----------
  r.get('/api/my/ads', auth, role('seller'), (req) => all(`${AD_SELECT} WHERE a.seller_id=? ORDER BY a.created_at DESC`, req.user.id));

  r.post('/api/ads', auth, role('seller'), (req) => {
    const b = req.body;
    const cad = (b.cadNum || '').trim();
    const chk = DzkAdapter.checkParcel(cad); // перевірка в ДЗК
    need(chk.ok, chk.error, 422);
    need(+b.area > 0, 'Площа має бути більшою за 0');
    need(+b.price > 0, 'Ціна має бути більшою за 0');
    need(PURPOSES.includes(b.purpose), 'Оберіть цільове призначення');
    need((b.address || '').trim().length >= 5, 'Вкажіть адресу ділянки');
    need(!one("SELECT id FROM ads WHERE cad_num=? AND status='Активне'", cad), 'На цю ділянку вже є активне оголошення', 409);
    const p = one('SELECT * FROM parcels WHERE cad_num=?', cad);
    if (p) need(p.owner_id === req.user.id, 'Ділянка зареєстрована за іншим власником', 403);
    else run('INSERT INTO parcels (cad_num,area,address,region,purpose,norm_value,owner_id) VALUES (?,?,?,?,?,?,?)',
      cad, +b.area, b.address.trim(), b.region || 'Львівська', b.purpose, +b.normValue || 0, req.user.id);
    const id = run('INSERT INTO ads (cad_num,seller_id,price,description) VALUES (?,?,?,?)', cad, req.user.id, +b.price, b.description || '').lastInsertRowid;
    log(req.user.id, 'Нове оголошення', `#${id}, ${cad}`);
    return one(`${AD_SELECT} WHERE a.id=?`, id);
  });

  r.del('/api/ads/:id', auth, role('seller'), (req) => {
    const ad = one('SELECT * FROM ads WHERE id=?', +req.params.id);
    need(ad && ad.seller_id === req.user.id, 'Оголошення не знайдено', 404);
    need(ad.status === 'Активне', 'Оголошення вже неактивне');
    run("UPDATE ads SET status='Знято' WHERE id=?", ad.id);
    log(req.user.id, 'Зняття оголошення', `#${ad.id}`);
    return { ok: true };
  });

  // ---------- UC: подати заявку (покупець) та розглянути її (продавець) ----------
  const REQ_SELECT = `SELECT r.*, a.cad_num, a.price, a.seller_id, p.address, p.area, b.pib AS buyer_pib, b.phone AS buyer_phone,
      s.pib AS seller_pib, d.id AS deal_id
    FROM requests r JOIN ads a ON a.id=r.ad_id JOIN parcels p ON p.cad_num=a.cad_num
    JOIN users b ON b.id=r.buyer_id JOIN users s ON s.id=a.seller_id LEFT JOIN deals d ON d.request_id=r.id`;

  r.post('/api/ads/:id/requests', auth, role('buyer'), (req) => {
    const ad = one('SELECT * FROM ads WHERE id=?', +req.params.id);
    need(ad && ad.status === 'Активне', 'Оголошення недоступне', 404);
    need(!one("SELECT id FROM requests WHERE ad_id=? AND buyer_id=? AND status IN ('Нова','Погоджена')", ad.id, req.user.id), 'Ви вже подали заявку на цю ділянку', 409);
    const offered = req.body.offeredPrice ? +req.body.offeredPrice : null;
    need(offered === null || offered > 0, 'Запропонована ціна має бути більшою за 0');
    const id = run('INSERT INTO requests (ad_id,buyer_id,offered_price) VALUES (?,?,?)', ad.id, req.user.id, offered).lastInsertRowid;
    log(req.user.id, 'Заявка на купівлю', `#${id} на оголошення #${ad.id}`);
    return one(`${REQ_SELECT} WHERE r.id=?`, id);
  });

  r.get('/api/requests', auth, (req) => {
    const u = req.user;
    if (u.role === 'buyer') return all(`${REQ_SELECT} WHERE r.buyer_id=? ORDER BY r.id DESC`, u.id);
    if (u.role === 'seller') return all(`${REQ_SELECT} WHERE a.seller_id=? ORDER BY r.id DESC`, u.id);
    if (u.role === 'manager' || u.role === 'admin') return all(`${REQ_SELECT} ORDER BY r.id DESC`);
    return [];
  });

  r.post('/api/requests/:id/decision', auth, role('seller'), (req) => {
    const rq = one(`${REQ_SELECT} WHERE r.id=?`, +req.params.id);
    need(rq && rq.seller_id === req.user.id, 'Заявку не знайдено', 404);
    need(rq.status === 'Нова', 'Заявку вже розглянуто');
    const st = req.body.accept ? 'Погоджена' : 'Відхилена';
    run('UPDATE requests SET status=? WHERE id=?', st, rq.id);
    log(req.user.id, 'Рішення по заявці', `#${rq.id}: ${st}`);
    return one(`${REQ_SELECT} WHERE r.id=?`, rq.id);
  });

  // ---------- UC: оформити угоду (менеджер) ----------
  const DEAL_SELECT = `SELECT d.*, r.buyer_id, r.ad_id, a.cad_num, a.seller_id, p.address, p.area, p.purpose,
      b.pib AS buyer_pib, s.pib AS seller_pib, m.pib AS manager_pib, n.pib AS notary_pib
    FROM deals d JOIN requests r ON r.id=d.request_id JOIN ads a ON a.id=r.ad_id JOIN parcels p ON p.cad_num=a.cad_num
    JOIN users b ON b.id=r.buyer_id JOIN users s ON s.id=a.seller_id JOIN users m ON m.id=d.manager_id
    LEFT JOIN users n ON n.id=d.notary_id`;
  const getDeal = (id) => { const d = one(`${DEAL_SELECT} WHERE d.id=?`, id); need(d, 'Угоду не знайдено', 404); return d; };
  /** Перевіряє, чи має користувач стосунок до угоди. */
  const canSee = (u, d) => ['manager', 'admin', 'notary'].includes(u.role) || d.buyer_id === u.id || d.seller_id === u.id;

  r.post('/api/requests/:id/deal', auth, role('manager'), (req) => {
    const rq = one(`${REQ_SELECT} WHERE r.id=?`, +req.params.id);
    need(rq, 'Заявку не знайдено', 404);
    need(rq.status === 'Погоджена', 'Угоду можна оформити лише за погодженою заявкою');
    need(!rq.deal_id, 'Угоду за цією заявкою вже оформлено', 409);
    const chk = DzkAdapter.checkParcel(rq.cad_num); // повторна перевірка в ДЗК перед договором
    if (!chk.ok) {
      run("UPDATE requests SET status='Скасована' WHERE id=?", rq.id);
      throw new HttpError(422, chk.error + ' — угоду скасовано');
    }
    const amount = rq.offered_price || rq.price;
    const notary = one("SELECT id FROM users WHERE role='notary' AND blocked=0 ORDER BY id LIMIT 1");
    const contractNo = `ДКП-${new Date().getFullYear()}-${String(rq.id).padStart(5, '0')}`;
    const id = run("INSERT INTO deals (request_id,manager_id,notary_id,contract_no,amount,status) VALUES (?,?,?,?,?,'Виконання угоди')",
      rq.id, req.user.id, notary?.id ?? null, contractNo, amount).lastInsertRowid;
    // інші заявки на це оголошення автоматично відхиляються
    run("UPDATE requests SET status='Відхилена' WHERE ad_id=? AND id<>? AND status='Нова'", rq.ad_id, rq.id);
    log(req.user.id, 'Оформлення угоди', `${contractNo}, сума ${amount}`);
    return getDeal(id);
  });

  r.get('/api/deals', auth, (req) => {
    const u = req.user;
    if (['manager', 'admin'].includes(u.role)) return all(`${DEAL_SELECT} ORDER BY d.id DESC`);
    if (u.role === 'notary') return all(`${DEAL_SELECT} WHERE d.notary_id=? ORDER BY d.id DESC`, u.id);
    return all(`${DEAL_SELECT} WHERE r.buyer_id=? OR a.seller_id=? ORDER BY d.id DESC`, u.id, u.id);
  });

  r.get('/api/deals/:id', auth, (req) => {
    const d = getDeal(+req.params.id);
    need(canSee(req.user, d), 'Немає доступу до угоди', 403);
    d.payments = all('SELECT * FROM payments WHERE deal_id=? ORDER BY id', d.id);
    return d;
  });

  /** Переводить угоду в стан «Очікує посвідчення», коли обидві паралельні гілки завершено (вузол злиття). */
  const joinBranches = (id) => {
    const d = one('SELECT * FROM deals WHERE id=?', id);
    if (d.payment_status === 'Оплачено' && d.docs_status === 'Документи готові' && d.status === 'Виконання угоди')
      run("UPDATE deals SET status='Очікує посвідчення' WHERE id=?", id);
  };

  // UC: оплатити ділянку (покупець) — гілка «оплата»
  r.post('/api/deals/:id/pay', auth, role('buyer'), (req) => {
    const d = getDeal(+req.params.id);
    need(d.buyer_id === req.user.id, 'Немає доступу до угоди', 403);
    need(d.status === 'Виконання угоди' && d.payment_status !== 'Оплачено', 'Оплата зараз недоступна');
    const tries = one("SELECT COUNT(*) c FROM payments WHERE deal_id=? AND status='Відхилено'", d.id).c;
    need(tries < 3, 'Вичерпано 3 спроби оплати, зверніться до менеджера');
    const res = BankAdapter.pay(d.amount, String(req.body.card || '').replace(/\D/g, '').slice(-4) || '1111');
    run('INSERT INTO payments (deal_id,amount,status,tx_id) VALUES (?,?,?,?)', d.id, d.amount, res.ok ? 'Проведено' : 'Відхилено', res.txId || null);
    if (!res.ok) {
      log(req.user.id, 'Платіж відхилено', `${d.contract_no}: ${res.error}`);
      if (tries + 1 >= 3) run("UPDATE deals SET status='Скасовано', closed_at=datetime('now','localtime') WHERE id=?", d.id);
      throw new HttpError(402, res.error);
    }
    run("UPDATE deals SET payment_status='Оплачено' WHERE id=?", d.id);
    log(req.user.id, 'Оплата', `${d.contract_no}, ${res.txId}`);
    joinBranches(d.id);
    return getDeal(d.id);
  });

  // UC: підготувати довідки (продавець) — гілка «документи»
  r.post('/api/deals/:id/docs', auth, role('seller'), (req) => {
    const d = getDeal(+req.params.id);
    need(d.seller_id === req.user.id, 'Немає доступу до угоди', 403);
    need(d.status === 'Виконання угоди' && d.docs_status !== 'Документи готові', 'Документи зараз не потрібні');
    run("UPDATE deals SET docs_status='Документи готові' WHERE id=?", d.id);
    log(req.user.id, 'Документи надано', d.contract_no);
    joinBranches(d.id);
    return getDeal(d.id);
  });

  // UC: посвідчити договір (нотаріус)
  r.post('/api/deals/:id/certify', auth, role('notary'), (req) => {
    const d = getDeal(+req.params.id);
    need(d.status === 'Очікує посвідчення', 'Договір ще не готовий до посвідчення');
    run("UPDATE deals SET status='Посвідчено', notary_id=? WHERE id=?", req.user.id, d.id);
    log(req.user.id, 'Посвідчення договору', d.contract_no);
    return getDeal(d.id);
  });

  // UC: зареєструвати право власності (нотаріус → ДРРП)
  r.post('/api/deals/:id/register', auth, role('notary'), (req) => {
    const d = getDeal(+req.params.id);
    need(d.status === 'Посвідчено', 'Спочатку договір має бути посвідчено');
    const res = DrrpAdapter.registerOwnership(d.cad_num, d.buyer_pib);
    db.exec('BEGIN');
    try { // зміни виконуються в одній транзакції
      run("UPDATE deals SET status='Завершено', extract_no=?, closed_at=datetime('now','localtime') WHERE id=?", res.extractNo, d.id);
      run('UPDATE parcels SET owner_id=? WHERE cad_num=?', d.buyer_id, d.cad_num);
      run("UPDATE ads SET status='Продано' WHERE id=?", d.ad_id);
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
    log(req.user.id, 'Реєстрація права в ДРРП', `${d.contract_no}, ${res.extractNo}`);
    return getDeal(d.id);
  });

  // UC: скасувати угоду (менеджер)
  r.post('/api/deals/:id/cancel', auth, role('manager'), (req) => {
    const d = getDeal(+req.params.id);
    need(!['Завершено', 'Скасовано', 'Посвідчено'].includes(d.status), 'Угоду вже не можна скасувати');
    run("UPDATE deals SET status='Скасовано', closed_at=datetime('now','localtime') WHERE id=?", d.id);
    run("UPDATE requests SET status='Скасована' WHERE id=?", d.request_id);
    if (d.payment_status === 'Оплачено') run("INSERT INTO payments (deal_id,amount,status) VALUES (?,?,'Повернено')", d.id, -d.amount);
    log(req.user.id, 'Скасування угоди', `${d.contract_no}: ${req.body.reason || 'без причини'}`);
    return getDeal(d.id);
  });

  // ---------- UC: сформувати звіт (менеджер, адміністратор) ----------
  r.get('/api/stats', auth, role('manager', 'admin'), () => ({
    activeAds: one("SELECT COUNT(*) c FROM ads WHERE status='Активне'").c,
    soldAds: one("SELECT COUNT(*) c FROM ads WHERE status='Продано'").c,
    newRequests: one("SELECT COUNT(*) c FROM requests WHERE status='Нова'").c,
    dealsInWork: one("SELECT COUNT(*) c FROM deals WHERE status NOT IN ('Завершено','Скасовано')").c,
    dealsDone: one("SELECT COUNT(*) c FROM deals WHERE status='Завершено'").c,
    turnover: one("SELECT COALESCE(SUM(amount),0) s FROM deals WHERE status='Завершено'").s,
    byPurpose: all(`SELECT p.purpose, COUNT(*) AS cnt, ROUND(AVG(a.price/p.area)) AS avg_per_ha
      FROM ads a JOIN parcels p ON p.cad_num=a.cad_num WHERE a.status IN ('Активне','Продано') GROUP BY p.purpose ORDER BY cnt DESC`),
    byStatus: all('SELECT status, COUNT(*) AS cnt FROM deals GROUP BY status'),
  }));

  // ---------- адміністрування ----------
  r.get('/api/users', auth, role('admin'), () => all('SELECT * FROM users ORDER BY id').map(publicUser));
  r.post('/api/users/:id/role', auth, role('admin'), (req) => {
    need(ROLES.includes(req.body.role), 'Невідома роль');
    run('UPDATE users SET role=? WHERE id=?', req.body.role, +req.params.id);
    log(req.user.id, 'Зміна ролі', `користувач #${req.params.id} → ${req.body.role}`);
    return publicUser(one('SELECT * FROM users WHERE id=?', +req.params.id));
  });
  r.post('/api/users/:id/block', auth, role('admin'), (req) => {
    need(+req.params.id !== req.user.id, 'Не можна заблокувати власний обліковий запис');
    run('UPDATE users SET blocked=? WHERE id=?', req.body.blocked ? 1 : 0, +req.params.id);
    if (req.body.blocked) run('DELETE FROM sessions WHERE user_id=?', +req.params.id);
    log(req.user.id, req.body.blocked ? 'Блокування' : 'Розблокування', `користувач #${req.params.id}`);
    return publicUser(one('SELECT * FROM users WHERE id=?', +req.params.id));
  });
  r.get('/api/audit', auth, role('admin'), () =>
    all('SELECT a.*, u.pib FROM audit a LEFT JOIN users u ON u.id=a.user_id ORDER BY a.id DESC LIMIT 200'));

  return r;
}

module.exports = { buildRoutes };
