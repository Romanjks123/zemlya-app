/** components.jsx — спільні компоненти інтерфейсу. */
import React, { useEffect, useState } from 'react';

/** Хук простої маршрутизації на основі location.hash (#/шлях). */
export function useHashRoute() {
  const read = () => (location.hash.slice(1) || '/');
  const [route, setRoute] = useState(read());
  useEffect(() => {
    const on = () => { setRoute(read()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}
export const go = (path) => { location.hash = path; };

/** Хук завантаження даних з API з обробкою стану завантаження та помилок. */
export function useLoad(fn, deps = []) {
  const [state, setState] = useState({ data: null, error: '', loading: true });
  const reload = () => fn().then((data) => setState({ data, error: '', loading: false }), (e) => setState({ data: null, error: e.message, loading: false }));
  useEffect(() => { reload(); }, deps);
  return { ...state, reload };
}

export const Notice = ({ kind = 'info', children }) => children ? <div className={`notice ${kind}`}>{children}</div> : null;

const STATUS_COLORS = {
  'Активне': 'green', 'Нова': 'blue', 'Погоджена': 'green', 'Відхилена': 'red', 'Скасована': 'red', 'Знято': 'grey', 'Продано': 'violet',
  'Виконання угоди': 'blue', 'Очікує посвідчення': 'orange', 'Посвідчено': 'teal', 'Завершено': 'violet', 'Скасовано': 'red',
  'Оплачено': 'green', 'Очікує оплати': 'orange', 'Документи готові': 'green', 'Збір довідок': 'orange',
};
export const Badge = ({ s }) => <span className={`badge ${STATUS_COLORS[s] || 'grey'}`}>{s}</span>;

export const Field = ({ label, hint, children }) => (
  <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>
);

export const Empty = ({ children }) => <div className="empty">{children}</div>;
