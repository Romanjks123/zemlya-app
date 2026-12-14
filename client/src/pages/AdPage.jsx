/** AdPage.jsx — картка ділянки та подання заявки на купівлю (UC «Подати заявку»). */
import React, { useState } from 'react';
import { api, money, ha } from '../api';
import { useLoad, Notice, Badge, Field, go } from '../components';

export default function AdPage({ id, user }) {
  const ad = useLoad(() => api('/ads/' + id), [id]);
  const [offer, setOffer] = useState('');
  const [msg, setMsg] = useState({ kind: '', text: '' });
  if (ad.error) return <Notice kind="error">{ad.error}</Notice>;
  if (!ad.data) return null;
  const a = ad.data;

  const submit = async (e) => {
    e.preventDefault();
    try {
      await api(`/ads/${a.id}/requests`, { method: 'POST', body: { offeredPrice: offer || null } });
      setMsg({ kind: 'success', text: 'Заявку подано. Продавець розгляне її найближчим часом — статус дивіться в розділі «Заявки».' });
    } catch (err) { setMsg({ kind: 'error', text: err.message }); }
  };

  return (
    <div className="detail">
      <button className="btn ghost" onClick={() => history.back()}>← До каталогу</button>
      <div className="detail-grid">
        <div className="card">
          <div className="detail-head"><h2>{a.address}</h2><Badge s={a.status} /></div>
          <div className="price big">{money(a.price)} <span className="muted small">({money(a.price_per_ha)} / га)</span></div>
          <p>{a.description}</p>
          <table className="kv">
            <tbody>
              <tr><th>Кадастровий номер</th><td><code>{a.cad_num}</code></td></tr>
              <tr><th>Площа</th><td>{ha(a.area)}</td></tr>
              <tr><th>Цільове призначення</th><td>{a.purpose}</td></tr>
              <tr><th>Область</th><td>{a.region}</td></tr>
              <tr><th>Нормативна грошова оцінка</th><td>{money(a.norm_value)}</td></tr>
              <tr><th>Обмеження</th><td>{a.restrictions || 'немає'}</td></tr>
              <tr><th>Дата публікації</th><td>{a.created_at.slice(0, 10)}</td></tr>
            </tbody>
          </table>
        </div>
        <aside className="card">
          <h3>Продавець</h3>
          <p><b>{a.seller_pib}</b><br /><span className="muted">{user ? a.seller_phone : 'Телефон доступний після входу'}</span></p>
          {a.status !== 'Активне' ? <Notice>Оголошення неактивне.</Notice>
            : !user ? <button className="btn primary wide" onClick={() => go('/login')}>Увійти, щоб подати заявку</button>
            : user.role !== 'buyer' ? <Notice>Подати заявку може лише користувач з роллю «Покупець».</Notice>
            : (
              <form onSubmit={submit}>
                <Field label="Ваша пропозиція ціни, грн" hint="Залиште порожнім, щоб погодитися з ціною продавця">
                  <input type="number" min="1" value={offer} onChange={(e) => setOffer(e.target.value)} placeholder={a.price} />
                </Field>
                <button className="btn primary wide">Подати заявку на купівлю</button>
              </form>
            )}
          <Notice kind={msg.kind}>{msg.text}</Notice>
        </aside>
      </div>
    </div>
  );
}
