/** Login.jsx — вхід і реєстрація користувача (UC «Увійти», «Зареєструватися»). */
import React, { useState } from 'react';
import { api } from '../api';
import { Notice, Field } from '../components';

export default function Login({ onLogin }) {
  const [mode, setMode] = useState('login');
  const [f, setF] = useState({ pib: '', email: '', phone: '', password: '', role: 'buyer' });
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault(); setErr('');
    try {
      const res = await api(mode === 'login' ? '/auth/login' : '/auth/register', { method: 'POST', body: f });
      onLogin(res);
    } catch (e2) { setErr(e2.message); }
  };

  return (
    <div className="auth card">
      <div className="tabs">
        <button className={mode === 'login' ? 'on' : ''} onClick={() => setMode('login')}>Вхід</button>
        <button className={mode === 'reg' ? 'on' : ''} onClick={() => setMode('reg')}>Реєстрація</button>
      </div>
      <form onSubmit={submit}>
        {mode === 'reg' && <Field label="Прізвище, ім'я, по батькові"><input value={f.pib} onChange={set('pib')} required /></Field>}
        <Field label="Email"><input type="email" value={f.email} onChange={set('email')} required /></Field>
        {mode === 'reg' && <Field label="Телефон"><input value={f.phone} onChange={set('phone')} placeholder="+380…" /></Field>}
        <Field label="Пароль" hint={mode === 'reg' ? 'Щонайменше 8 символів' : ''}><input type="password" value={f.password} onChange={set('password')} required /></Field>
        {mode === 'reg' && (
          <Field label="Я хочу">
            <select value={f.role} onChange={set('role')}><option value="buyer">купити ділянку (Покупець)</option><option value="seller">продати ділянку (Продавець)</option></select>
          </Field>
        )}
        <Notice kind="error">{err}</Notice>
        <button className="btn primary wide">{mode === 'login' ? 'Увійти' : 'Зареєструватися'}</button>
      </form>
      {mode === 'login' && <p className="muted small">Тестові облікові записи: buyer@, seller@, manager@, notary@, admin@zemlya.ua — пароль 12345678</p>}
    </div>
  );
}
