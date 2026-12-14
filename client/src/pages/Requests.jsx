/** Requests.jsx — заявки на купівлю: розгляд продавцем, оформлення угоди менеджером. */
import React, { useState } from 'react';
import { api, money } from '../api';
import { useLoad, Notice, Badge, Empty, go } from '../components';

export default function Requests({ user }) {
  const list = useLoad(() => api('/requests'));
  const [msg, setMsg] = useState({});
  const act = async (fn, ok) => {
    try { const r = await fn(); setMsg({ kind: 'success', text: ok(r) }); list.reload(); } catch (e) { setMsg({ kind: 'error', text: e.message }); }
  };
  const decide = (id, accept) => act(() => api(`/requests/${id}/decision`, { method: 'POST', body: { accept } }), () => accept ? 'Заявку погоджено. Менеджер оформить договір.' : 'Заявку відхилено.');
  const makeDeal = (id) => act(() => api(`/requests/${id}/deal`, { method: 'POST' }), (d) => `Ділянку перевірено в ДЗК. Сформовано договір ${d.contract_no}.`);

  return (
    <div>
      <div className="section-head"><h2>{user.role === 'buyer' ? 'Мої заявки' : 'Заявки на купівлю'}</h2></div>
      <Notice kind={msg.kind}>{msg.text}</Notice>
      {list.data?.length === 0 && <Empty>Заявок поки немає.</Empty>}
      {list.data?.length > 0 && (
        <table className="table card">
          <thead><tr><th>№</th><th>Дата</th><th>Ділянка</th><th>Покупець</th><th>Ціна / пропозиція</th><th>Статус</th><th>Дії</th></tr></thead>
          <tbody>{list.data.map((r) => (
            <tr key={r.id}>
              <td>{r.id}</td><td>{r.created_at.slice(0, 10)}</td>
              <td><a href={'#/ad/' + r.ad_id}>{r.address}</a></td>
              <td>{r.buyer_pib}</td>
              <td>{money(r.price)}{r.offered_price && <><br /><b>{money(r.offered_price)}</b></>}</td>
              <td><Badge s={r.status} /></td>
              <td className="actions">
                {user.role === 'seller' && r.status === 'Нова' && <>
                  <button className="btn small primary" onClick={() => decide(r.id, true)}>Погодити</button>
                  <button className="btn small danger" onClick={() => decide(r.id, false)}>Відхилити</button></>}
                {user.role === 'manager' && r.status === 'Погоджена' && !r.deal_id && <button className="btn small primary" onClick={() => makeDeal(r.id)}>Оформити угоду</button>}
                {r.deal_id && <button className="btn small ghost" onClick={() => go('/deal/' + r.deal_id)}>Угода →</button>}
              </td>
            </tr>
          ))}</tbody>
        </table>
      )}
    </div>
  );
}
