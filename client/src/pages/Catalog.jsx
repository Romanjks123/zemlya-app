/** Catalog.jsx — каталог земельних ділянок з пошуком і фільтрами (UC «Шукати ділянку»). */
import React, { useState } from 'react';
import { api, money, ha } from '../api';
import { useLoad, Notice, Empty, go } from '../components';

const PURPOSE_ICON = { 'Житлова забудова': '🏡', 'Сільське господарство': '🌾', 'Садівництво': '🍏', 'Комерційне використання': '🏢' };

export default function Catalog() {
  const [f, setF] = useState({ q: '', purpose: '', region: '', minArea: '', maxArea: '', maxPrice: '', sort: 'new' });
  const [applied, setApplied] = useState(f);
  const meta = useLoad(() => api('/meta'));
  const qs = new URLSearchParams(Object.entries(applied).filter(([, v]) => v)).toString();
  const ads = useLoad(() => api('/ads?' + qs), [qs]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  return (
    <div className="catalog">
      <form className="filters card" onSubmit={(e) => { e.preventDefault(); setApplied(f); }}>
        <h3>Пошук ділянки</h3>
        <input placeholder="Адреса, кадастровий номер…" value={f.q} onChange={set('q')} />
        <select value={f.purpose} onChange={set('purpose')}>
          <option value="">Будь-яке призначення</option>
          {meta.data?.purposes.map((p) => <option key={p}>{p}</option>)}
        </select>
        <select value={f.region} onChange={set('region')}>
          <option value="">Усі області</option>
          {meta.data?.regions.map((p) => <option key={p}>{p}</option>)}
        </select>
        <div className="row2">
          <input type="number" step="0.01" min="0" placeholder="Площа від, га" value={f.minArea} onChange={set('minArea')} />
          <input type="number" step="0.01" min="0" placeholder="до, га" value={f.maxArea} onChange={set('maxArea')} />
        </div>
        <input type="number" min="0" placeholder="Ціна до, грн" value={f.maxPrice} onChange={set('maxPrice')} />
        <select value={f.sort} onChange={set('sort')}>
          <option value="new">Спочатку нові</option><option value="price">Спочатку дешевші</option><option value="area">Спочатку більші</option>
        </select>
        <button className="btn primary">Знайти</button>
        <button type="button" className="btn ghost" onClick={() => { const e = { q: '', purpose: '', region: '', minArea: '', maxArea: '', maxPrice: '', sort: 'new' }; setF(e); setApplied(e); }}>Скинути</button>
      </form>
      <section>
        <div className="section-head"><h2>Ділянки на продаж</h2>{ads.data && <span className="muted">Знайдено: {ads.data.length}</span>}</div>
        <Notice kind="error">{ads.error}</Notice>
        {ads.data?.length === 0 && <Empty>За вашим запитом ділянок не знайдено. Змініть умови пошуку.</Empty>}
        <div className="grid">
          {ads.data?.map((a) => (
            <article key={a.id} className="ad card" onClick={() => go('/ad/' + a.id)}>
              <div className={`ad-img p${(a.id % 4)}`}><span>{PURPOSE_ICON[a.purpose]}</span><em>{a.purpose}</em></div>
              <div className="ad-body">
                <div className="price">{money(a.price)}</div>
                <div className="muted small">{money(a.price_per_ha)} / га</div>
                <div className="addr">{a.address}</div>
                <div className="meta"><span>{ha(a.area)}</span><span>{a.region} обл.</span></div>
                <code className="cad">{a.cad_num}</code>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
