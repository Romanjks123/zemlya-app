/** Admin.jsx — керування користувачами та журнал дій (роль «Адміністратор»). */
import React from 'react';
import { api, ROLE_NAMES } from '../api';
import { useLoad, Badge } from '../components';

export default function Admin({ user }) {
  const users = useLoad(() => api('/users'));
  const audit = useLoad(() => api('/audit'));
  const setRole = async (id, role) => { await api(`/users/${id}/role`, { method: 'POST', body: { role } }); users.reload(); audit.reload(); };
  const block = async (id, blocked) => { await api(`/users/${id}/block`, { method: 'POST', body: { blocked } }); users.reload(); audit.reload(); };
  return (
    <div>
      <div className="section-head"><h2>Користувачі</h2></div>
      <table className="table card">
        <thead><tr><th>№</th><th>ПІБ</th><th>Email</th><th>Роль</th><th>Стан</th><th /></tr></thead>
        <tbody>{users.data?.map((u) => (
          <tr key={u.id}><td>{u.id}</td><td>{u.pib}</td><td>{u.email}</td>
            <td><select value={u.role} disabled={u.id === user.id} onChange={(e) => setRole(u.id, e.target.value)}>
              {Object.entries(ROLE_NAMES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></td>
            <td><Badge s={u.blocked ? 'Скасовано' : 'Активне'} /></td>
            <td>{u.id !== user.id && <button className="btn small ghost" onClick={() => block(u.id, !u.blocked)}>{u.blocked ? 'Розблокувати' : 'Заблокувати'}</button>}</td></tr>
        ))}</tbody>
      </table>
      <div className="section-head"><h2>Журнал дій</h2></div>
      <table className="table card">
        <thead><tr><th>Час</th><th>Користувач</th><th>Дія</th><th>Деталі</th></tr></thead>
        <tbody>{audit.data?.slice(0, 30).map((a) => <tr key={a.id}><td className="small">{a.ts}</td><td>{a.pib || '—'}</td><td>{a.action}</td><td className="small">{a.details}</td></tr>)}</tbody>
      </table>
    </div>
  );
}
