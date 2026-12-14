/** Deals.jsx — список угод і картка угоди з етапами процесу (діаграми станів і діяльності). */
import React, { useState } from 'react';
import { api, money, ha } from '../api';
import { useLoad, Notice, Badge, Empty, Field, go } from '../components';

export function DealList() {
  const list = useLoad(() => api('/deals'));
  return (
    <div>
      <div className="section-head"><h2>Угоди</h2></div>
      {list.data?.length === 0 && <Empty>Угод поки немає.</Empty>}
      {list.data?.length > 0 && (
        <table className="table card">
          <thead><tr><th>Договір</th><th>Ділянка</th><th>Продавець → Покупець</th><th>Сума</th><th>Статус</th></tr></thead>
          <tbody>{list.data.map((d) => (
            <tr key={d.id} className="click" onClick={() => go('/deal/' + d.id)}>
              <td><b>{d.contract_no}</b><br /><span className="muted small">{d.created_at.slice(0, 10)}</span></td>
              <td>{d.address}</td><td>{d.seller_pib} → {d.buyer_pib}</td><td>{money(d.amount)}</td><td><Badge s={d.status} /></td>
            </tr>))}
          </tbody>
        </table>
      )}
    </div>
  );
}

/** Етапи угоди для індикатора прогресу. */
const STEPS = ['Договір сформовано', 'Оплата і документи', 'Посвідчення', 'Реєстрація в ДРРП', 'Завершено'];
const stepIndex = (d) => ({ 'Виконання угоди': 1, 'Очікує посвідчення': 2, 'Посвідчено': 3, 'Завершено': 5 }[d.status] ?? 0);

export function DealPage({ id, user }) {
  const deal = useLoad(() => api('/deals/' + id), [id]);
  const [msg, setMsg] = useState({});
  const [card, setCard] = useState('4441 1111 2222 3333');
  if (deal.error) return <Notice kind="error">{deal.error}</Notice>;
  if (!deal.data) return null;
  const d = deal.data;
  const act = async (path, body, ok) => {
    try { await api(`/deals/${d.id}/${path}`, { method: 'POST', body }); setMsg({ kind: 'success', text: ok }); }
    catch (e) { setMsg({ kind: 'error', text: e.message }); }
    deal.reload();
  };
  const cur = stepIndex(d);
  const cancelled = d.status === 'Скасовано';

  return (
    <div>
      <button className="btn ghost" onClick={() => go('/deals')}>← До списку угод</button>
      <div className="section-head"><h2>Угода {d.contract_no}</h2><Badge s={d.status} /></div>
      {!cancelled && (
        <ol className="steps">
          {STEPS.map((s, i) => <li key={s} className={i < cur ? 'done' : i === cur ? 'cur' : ''}><span>{i < cur ? '✓' : i + 1}</span>{s}</li>)}
        </ol>
      )}
      <Notice kind={msg.kind}>{msg.text}</Notice>
      <div className="detail-grid">
        <div className="card">
          <table className="kv"><tbody>
            <tr><th>Ділянка</th><td>{d.address}<br /><code>{d.cad_num}</code>, {ha(d.area)}, {d.purpose}</td></tr>
            <tr><th>Продавець</th><td>{d.seller_pib}</td></tr>
            <tr><th>Покупець</th><td>{d.buyer_pib}</td></tr>
            <tr><th>Сума договору</th><td><b>{money(d.amount)}</b></td></tr>
            <tr><th>Менеджер</th><td>{d.manager_pib}</td></tr>
            <tr><th>Нотаріус</th><td>{d.notary_pib || '—'}</td></tr>
            <tr><th>Оплата</th><td><Badge s={d.payment_status} /></td></tr>
            <tr><th>Документи продавця</th><td><Badge s={d.docs_status} /></td></tr>
            {d.extract_no && <tr><th>Витяг з ДРРП</th><td><b>{d.extract_no}</b></td></tr>}
          </tbody></table>
          {d.payments?.length > 0 && (<>
            <h4>Платежі</h4>
            <table className="table"><thead><tr><th>Дата</th><th>Сума</th><th>Статус</th><th>Транзакція</th></tr></thead>
              <tbody>{d.payments.map((p) => <tr key={p.id}><td>{p.created_at}</td><td>{money(p.amount)}</td><td>{p.status}</td><td>{p.tx_id || '—'}</td></tr>)}</tbody></table>
          </>)}
        </div>
        <aside className="card">
          <h3>Дії</h3>
          {user.role === 'buyer' && d.status === 'Виконання угоди' && d.payment_status !== 'Оплачено' && (
            <form onSubmit={(e) => { e.preventDefault(); act('pay', { card }, 'Оплату проведено банком.'); }}>
              <Field label="Номер картки (тестовий)" hint="Картка, що закінчується на 0000, імітує відмову банку"><input value={card} onChange={(e) => setCard(e.target.value)} /></Field>
              <button className="btn primary wide">Оплатити {money(d.amount)}</button>
            </form>)}
          {user.role === 'seller' && d.status === 'Виконання угоди' && d.docs_status !== 'Документи готові' &&
            <button className="btn primary wide" onClick={() => act('docs', {}, 'Довідки передано нотаріусу.')}>Підтвердити подання довідок</button>}
          {user.role === 'notary' && d.status === 'Очікує посвідчення' &&
            <button className="btn primary wide" onClick={() => act('certify', {}, 'Договір посвідчено.')}>Посвідчити договір</button>}
          {user.role === 'notary' && d.status === 'Посвідчено' &&
            <button className="btn primary wide" onClick={() => act('register', {}, 'Право власності зареєстровано в ДРРП.')}>Зареєструвати право в ДРРП</button>}
          {user.role === 'manager' && ['Виконання угоди', 'Очікує посвідчення'].includes(d.status) &&
            <button className="btn danger wide" onClick={() => act('cancel', { reason: 'За зверненням сторони' }, 'Угоду скасовано.')}>Скасувати угоду</button>}
          {d.status === 'Завершено' && <Notice kind="success">Угоду завершено. Право власності зареєстровано, витяг {d.extract_no} надіслано покупцю.</Notice>}
          {cancelled && <Notice kind="error">Угоду скасовано.</Notice>}
          <p className="muted small">Ваша роль: {user.role === 'buyer' ? 'покупець' : user.role === 'seller' ? 'продавець' : user.role === 'notary' ? 'нотаріус' : 'менеджер'}. Кнопки дій з'являються, коли настає ваш етап.</p>
        </aside>
      </div>
    </div>
  );
}
