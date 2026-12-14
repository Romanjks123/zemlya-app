/**
 * api.js — клієнт REST API. Зберігає токен сесії у localStorage
 * та додає його до кожного запиту в заголовку Authorization.
 */
const KEY = 'zemlya_session';

export const session = {
  get() { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } },
  set(s) { try { s ? localStorage.setItem(KEY, JSON.stringify(s)) : localStorage.removeItem(KEY); } catch { /* приватний режим */ } },
};

/** Виконує запит до API; у разі помилки кидає Error з текстом від сервера. */
export async function api(path, { method = 'GET', body } = {}) {
  const s = session.get();
  const res = await fetch('/api' + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(s?.token && { Authorization: 'Bearer ' + s.token }) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Помилка з\'єднання з сервером');
  return data;
}

/** Форматування грошових сум і площ для відображення. */
export const money = (v) => new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 0 }).format(v) + ' грн';
export const ha = (v) => (+v).toLocaleString('uk-UA', { maximumFractionDigits: 4 }) + ' га';

export const ROLE_NAMES = { buyer: 'Покупець', seller: 'Продавець', manager: 'Менеджер', notary: 'Нотаріус', admin: 'Адміністратор' };
