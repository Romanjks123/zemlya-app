/** App.jsx — головний компонент: шапка з меню за роллю користувача та маршрутизація сторінок. */
import React, { useState } from 'react';
import { api, session, ROLE_NAMES } from './api';
import { useHashRoute, go } from './components';
import Catalog from './pages/Catalog';
import AdPage from './pages/AdPage';
import Login from './pages/Login';
import MyAds from './pages/MyAds';
import Requests from './pages/Requests';
import { DealList, DealPage } from './pages/Deals';
import Stats from './pages/Stats';
import Admin from './pages/Admin';
import Help from './pages/Help';

/** Пункти меню, доступні кожній ролі. */
const MENU = {
  guest: [['/', 'Каталог'], ['/help', 'Довідка']],
  buyer: [['/', 'Каталог'], ['/requests', 'Мої заявки'], ['/deals', 'Угоди'], ['/help', 'Довідка']],
  seller: [['/', 'Каталог'], ['/my', 'Мої оголошення'], ['/requests', 'Заявки'], ['/deals', 'Угоди'], ['/help', 'Довідка']],
  manager: [['/', 'Каталог'], ['/requests', 'Заявки'], ['/deals', 'Угоди'], ['/stats', 'Звіт'], ['/help', 'Довідка']],
  notary: [['/', 'Каталог'], ['/deals', 'Угоди'], ['/help', 'Довідка']],
  admin: [['/', 'Каталог'], ['/stats', 'Звіт'], ['/admin', 'Адміністрування'], ['/help', 'Довідка']],
};

export default function App() {
  const [sess, setSess] = useState(session.get());
  const route = useHashRoute();
  const user = sess?.user;

  const login = (s) => { session.set(s); setSess(s); go('/'); };
  const logout = async () => { try { await api('/auth/logout', { method: 'POST' }); } catch { /* сесія вже недійсна */ } session.set(null); setSess(null); go('/'); };

  let page;
  const [, seg, id] = route.split('/');
  const needUser = (el) => (user ? el : <Login onLogin={login} />);
  switch (seg) {
    case '': page = <Catalog />; break;
    case 'ad': page = <AdPage id={id} user={user} />; break;
    case 'login': page = <Login onLogin={login} />; break;
    case 'my': page = needUser(<MyAds />); break;
    case 'requests': page = needUser(<Requests user={user} />); break;
    case 'deals': page = needUser(<DealList />); break;
    case 'deal': page = needUser(<DealPage id={id} user={user} />); break;
    case 'stats': page = needUser(<Stats />); break;
    case 'admin': page = needUser(<Admin user={user} />); break;
    case 'help': page = <Help />; break;
    default: page = <Catalog />;
  }

  return (
    <>
      <header className="top">
        <div className="wrap">
          <a className="logo" href="#/"><span>◆</span> ЗемляОблік</a>
          <nav>{MENU[user?.role || 'guest'].map(([p, t]) => <a key={p} href={'#' + p} className={route === p || (p !== '/' && route.startsWith(p)) ? 'on' : ''}>{t}</a>)}</nav>
          <div className="who">
            {user ? <><span>{user.pib}<small>{ROLE_NAMES[user.role]}</small></span><button className="btn small ghost light" onClick={logout}>Вийти</button></>
              : <button className="btn small light" onClick={() => go('/login')}>Увійти</button>}
          </div>
        </div>
      </header>
      <main className="wrap">{page}</main>
      <footer className="wrap muted small">© 2026 ЗемляОблік — інформаційна система обліку купівлі-продажу земельних ділянок. Курсова робота з МПІС.</footer>
    </>
  );
}
