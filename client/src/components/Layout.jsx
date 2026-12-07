// The app frame: navigation on the left (a tab bar on phones), the screen in the middle,
// and the wallet pass plus creators to discover on the right.
import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { api } from '../api';
import Icon from './Icon';
import Avatar from './Avatar';
import WalletPass from './WalletPass';

export default function Layout() {
  const { user, logout } = useAuth();
  const { unread, connected } = useSocket();
  const [creators, setCreators] = useState([]);
  const { pathname } = useLocation();

  useEffect(() => {
    api('/users?role=creator&limit=4').then((r) => setCreators(r.data)).catch(() => {});
  }, []);

  const nav = [
    { to: '/', label: 'Feed', icon: 'home', end: true },
    { to: '/explore', label: 'Discover', icon: 'explore' },
    ...(user.role === 'creator' ? [{ to: '/new', label: 'New post', icon: 'plus' }] : []),
    { to: '/chat', label: 'Messages', icon: 'chat' },
    { to: '/notifications', label: 'Alerts', icon: 'bell', badge: unread },
    { to: '/wallet', label: 'Wallet', icon: 'wallet' },
  ];

  return (
    <div className="shell">
      <aside className="rail">
        <Link to="/" className="brand" aria-label="CreatorHub home">
          <span className="brand-mark" aria-hidden="true" />
          CreatorHub
        </Link>

        <nav className="nav" aria-label="Main">
          {nav.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} className="nav-link">
              <Icon name={item.icon} size={22} />
              <span className="nav-label">{item.label}</span>
              {item.badge > 0 && <span className="badge">{item.badge > 9 ? '9+' : item.badge}</span>}
            </NavLink>
          ))}
        </nav>

        <div className="rail-me">
          <Link to={`/u/${user.username}`} className="me-link">
            <Avatar user={user} size={36} online={connected} />
            <span>
              <strong>{user.name}</strong>
              <small>{user.role === 'creator' ? 'Creator' : 'Fan'} account</small>
            </span>
          </Link>
          <div className="me-actions">
            <NavLink to="/settings" className="icon-btn" aria-label="Settings"><Icon name="settings" /></NavLink>
            <button type="button" className="icon-btn" onClick={logout} aria-label="Log out"><Icon name="logout" /></button>
          </div>
        </div>
      </aside>

      <main className="stage">
        <Outlet />
      </main>

      <aside className="side">
        {pathname !== '/wallet' && <WalletPass />}
        {creators.length > 0 && (
          <section className="side-block">
            <h2 className="side-title">Creators to discover</h2>
            <ul className="mini-list">
              {creators.map((c) => (
                <li key={c._id}>
                  <Link to={`/u/${c.username}`} className="mini-person">
                    <Avatar user={c} size={34} />
                    <span>
                      <strong>{c.name}</strong>
                      <small>{c.subscribersCount} subscribers</small>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <Link to="/explore" className="text-link">See all creators</Link>
          </section>
        )}
      </aside>
    </div>
  );
}
