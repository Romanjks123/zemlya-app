/** Stats.jsx — звіт менеджера: показники продажів і структура пропозиції (UC «Сформувати звіт»). */
import React from 'react';
import { api, money } from '../api';
import { useLoad } from '../components';

export default function Stats() {
  const { data } = useLoad(() => api('/stats'));
  if (!data) return null;
  const max = Math.max(1, ...data.byPurpose.map((p) => p.cnt));
  const tiles = [
    ['Активні оголошення', data.activeAds], ['Нові заявки', data.newRequests], ['Угоди в роботі', data.dealsInWork],
    ['Завершені угоди', data.dealsDone], ['Продані ділянки', data.soldAds], ['Обсяг продажів', money(data.turnover)],
  ];
  return (
    <div>
      <div className="section-head"><h2>Звіт про діяльність</h2><button className="btn ghost" onClick={() => print()}>Друкувати</button></div>
      <div className="tiles">{tiles.map(([k, v]) => <div key={k} className="tile card"><span>{k}</span><b>{v}</b></div>)}</div>
      <div className="detail-grid">
        <div className="card">
          <h3>Оголошення за цільовим призначенням</h3>
          {data.byPurpose.map((p) => (
            <div key={p.purpose} className="bar"><span>{p.purpose}</span><div><i style={{ width: (p.cnt / max * 100) + '%' }} /></div><b>{p.cnt}</b></div>
          ))}
        </div>
        <div className="card">
          <h3>Середня ціна за гектар</h3>
          <table className="table"><tbody>{data.byPurpose.map((p) => <tr key={p.purpose}><td>{p.purpose}</td><td className="num">{money(p.avg_per_ha)}</td></tr>)}</tbody></table>
          <h3>Угоди за статусом</h3>
          <table className="table"><tbody>{data.byStatus.map((s) => <tr key={s.status}><td>{s.status}</td><td className="num">{s.cnt}</td></tr>)}</tbody></table>
        </div>
      </div>
    </div>
  );
}
