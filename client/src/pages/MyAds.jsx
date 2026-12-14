/** MyAds.jsx — оголошення продавця та форма нового оголошення (UC «Подати оголошення»). */
import React, { useState } from 'react';
import { api, money, ha } from '../api';
import { useLoad, Notice, Badge, Field, Empty } from '../components';

const EMPTY = { cadNum: '', area: '', address: '', region: 'Львівська', purpose: 'Житлова забудова', normValue: '', price: '', description: '' };

export default function MyAds() {
  const list = useLoad(() => api('/my/ads'));
  const meta = useLoad(() => api('/meta'));
  const [f, setF] = useState(EMPTY);
  const [msg, setMsg] = useState({});
  const [open, setOpen] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    try {
      const ad = await api('/ads', { method: 'POST', body: f });
      setMsg({ kind: 'success', text: `Ділянку перевірено в ДЗК, оголошення №${ad.id} опубліковано.` });
      setF(EMPTY); setOpen(false); list.reload();
    } catch (err) { setMsg({ kind: 'error', text: err.message }); }
  };
  const withdraw = async (id) => { await api('/ads/' + id, { method: 'DELETE' }); list.reload(); };

  return (
    <div>
      <div className="section-head"><h2>Мої оголошення</h2><button className="btn primary" onClick={() => setOpen(!open)}>{open ? 'Закрити форму' : '+ Нове оголошення'}</button></div>
      <Notice kind={msg.kind}>{msg.text}</Notice>
      {open && (
        <form className="card form-grid" onSubmit={submit}>
          <Field label="Кадастровий номер" hint="Формат: XXXXXXXXXX:XX:XXX:XXXX — номер буде перевірено в ДЗК"><input value={f.cadNum} onChange={set('cadNum')} required placeholder="4610136800:03:001:0012" /></Field>
          <Field label="Площа, га"><input type="number" step="0.0001" min="0" value={f.area} onChange={set('area')} required /></Field>
          <Field label="Адреса / місцезнаходження"><input value={f.address} onChange={set('address')} required /></Field>
          <Field label="Область"><input value={f.region} onChange={set('region')} /></Field>
          <Field label="Цільове призначення">
            <select value={f.purpose} onChange={set('purpose')}>{meta.data?.purposes.map((p) => <option key={p}>{p}</option>)}</select>
          </Field>
          <Field label="Нормативна грошова оцінка, грн"><input type="number" min="0" value={f.normValue} onChange={set('normValue')} /></Field>
          <Field label="Ціна продажу, грн"><input type="number" min="1" value={f.price} onChange={set('price')} required /></Field>
          <Field label="Опис"><textarea rows="3" value={f.description} onChange={set('description')} /></Field>
          <button className="btn primary">Перевірити в ДЗК і опублікувати</button>
        </form>
      )}
      {list.data?.length === 0 && <Empty>У вас ще немає оголошень.</Empty>}
      {list.data?.length > 0 && (
        <table className="table card">
          <thead><tr><th>№</th><th>Ділянка</th><th>Площа</th><th>Ціна</th><th>Статус</th><th /></tr></thead>
          <tbody>{list.data.map((a) => (
            <tr key={a.id}><td>{a.id}</td><td><a href={'#/ad/' + a.id}>{a.address}</a><br /><code className="small">{a.cad_num}</code></td>
              <td>{ha(a.area)}</td><td>{money(a.price)}</td><td><Badge s={a.status} /></td>
              <td>{a.status === 'Активне' && <button className="btn small ghost" onClick={() => withdraw(a.id)}>Зняти</button>}</td></tr>
          ))}</tbody>
        </table>
      )}
    </div>
  );
}
