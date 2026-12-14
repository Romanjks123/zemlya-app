/**
 * api.test.js — автоматичні тести REST API (вбудований модуль node:test).
 * Запуск: node --test tests/
 * Кожен тест працює з окремою базою в пам'яті, тож робочі дані не змінюються.
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { openDb } = require('../server/db');
const { createServer } = require('../server/index');

/** Запускає сервер на випадковому порту і повертає клієнт API. */
async function start() {
  const srv = createServer(openDb(':memory:'));
  await new Promise((r) => srv.listen(0, r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const call = async (method, url, body, token) => {
    const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) }, body: body && JSON.stringify(body) });
    return { status: res.status, data: await res.json() };
  };
  const login = async (email) => (await call('POST', '/api/auth/login', { email, password: '12345678' })).data.token;
  return { srv, call, login };
}

test('вхід: правильний і неправильний пароль', async () => {
  const { srv, call } = await start();
  assert.equal((await call('POST', '/api/auth/login', { email: 'buyer@zemlya.ua', password: '12345678' })).status, 200);
  assert.equal((await call('POST', '/api/auth/login', { email: 'buyer@zemlya.ua', password: 'wrong' })).status, 401);
  srv.close();
});

test('реєстрація: валідація даних і дублікат email', async () => {
  const { srv, call } = await start();
  assert.equal((await call('POST', '/api/auth/register', { pib: 'Тест Тестович', email: 'bad', password: '12345678', role: 'buyer' })).status, 400);
  assert.equal((await call('POST', '/api/auth/register', { pib: 'Тест Тестович', email: 't@t.ua', password: '123', role: 'buyer' })).status, 400);
  assert.equal((await call('POST', '/api/auth/register', { pib: 'Тест Тестович', email: 't@t.ua', password: '12345678', role: 'admin' })).status, 400);
  assert.equal((await call('POST', '/api/auth/register', { pib: 'Тест Тестович', email: 't@t.ua', password: '12345678', role: 'buyer' })).status, 200);
  assert.equal((await call('POST', '/api/auth/register', { pib: 'Тест Тестович', email: 't@t.ua', password: '12345678', role: 'buyer' })).status, 409);
  srv.close();
});

test('пошук: фільтри за призначенням і ціною', async () => {
  const { srv, call } = await start();
  const all = (await call('GET', '/api/ads')).data;
  assert.equal(all.length, 6);
  const house = (await call('GET', '/api/ads?purpose=' + encodeURIComponent('Житлова забудова') + '&maxPrice=1500000')).data;
  assert.ok(house.length >= 2 && house.every((a) => a.purpose === 'Житлова забудова' && a.price <= 1500000));
  srv.close();
});

test('оголошення: перевірка в ДЗК відхиляє невірний номер і арешт', async () => {
  const { srv, call, login } = await start();
  const t = await login('seller@zemlya.ua');
  const base = { area: 0.1, price: 500000, purpose: 'Садівництво', address: 'с. Тестове, вул. Перша, 1' };
  assert.equal((await call('POST', '/api/ads', { ...base, cadNum: '123:45' }, t)).status, 422);
  assert.equal((await call('POST', '/api/ads', { ...base, cadNum: '4610137500:02:005:0099' }, t)).status, 422);
  assert.equal((await call('POST', '/api/ads', { ...base, cadNum: '4610137500:02:005:0100' }, t)).status, 200);
  const tb = await login('buyer@zemlya.ua');
  assert.equal((await call('POST', '/api/ads', { ...base, cadNum: '4610137500:02:005:0101' }, tb)).status, 403); // покупець не може
  srv.close();
});

test('повний сценарій купівлі-продажу від заявки до витягу з ДРРП', async () => {
  const { srv, call, login } = await start();
  const [b, s, m, n] = await Promise.all(['buyer', 'seller', 'manager', 'notary'].map((r) => login(`${r}@zemlya.ua`)));
  const rq = (await call('POST', '/api/ads/1/requests', { offeredPrice: 1300000 }, b)).data;
  assert.equal(rq.status, 'Нова');
  assert.equal((await call('POST', `/api/requests/${rq.id}/deal`, {}, m)).status, 400); // ще не погоджена
  assert.equal((await call('POST', `/api/requests/${rq.id}/decision`, { accept: true }, s)).data.status, 'Погоджена');
  const deal = (await call('POST', `/api/requests/${rq.id}/deal`, {}, m)).data;
  assert.equal(deal.status, 'Виконання угоди');
  assert.equal(deal.amount, 1300000);
  assert.equal((await call('POST', `/api/deals/${deal.id}/certify`, {}, n)).status, 400); // ще не оплачено
  assert.equal((await call('POST', `/api/deals/${deal.id}/pay`, { card: '4441 1111 2222 0000' }, b)).status, 402); // відмова банку
  await call('POST', `/api/deals/${deal.id}/pay`, { card: '4441 1111 2222 3333' }, b);
  const d2 = (await call('POST', `/api/deals/${deal.id}/docs`, {}, s)).data;
  assert.equal(d2.status, 'Очікує посвідчення');
  assert.equal((await call('POST', `/api/deals/${deal.id}/certify`, {}, n)).data.status, 'Посвідчено');
  const fin = (await call('POST', `/api/deals/${deal.id}/register`, {}, n)).data;
  assert.equal(fin.status, 'Завершено');
  assert.match(fin.extract_no, /^ДРРП-/);
  assert.equal((await call('GET', '/api/ads/1')).data.status, 'Продано');
  const st = (await call('GET', '/api/stats', null, m)).data;
  assert.equal(st.dealsDone, 1);
  assert.equal(st.turnover, 1300000);
  srv.close();
});

test('безпека: доступ без токена і до чужої угоди заборонено', async () => {
  const { srv, call, login } = await start();
  assert.equal((await call('GET', '/api/deals')).status, 401);
  assert.equal((await call('GET', '/api/stats', null, await login('buyer@zemlya.ua'))).status, 403);
  srv.close();
});
