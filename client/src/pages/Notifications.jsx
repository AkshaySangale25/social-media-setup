import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, timeAgo } from '../api';
import { useSocket } from '../context/SocketContext';
import Avatar from '../components/Avatar';

export default function Notifications() {
  const { socket, setUnread } = useSocket();
  const [items, setItems] = useState(null);

  useEffect(() => {
    api('/notifications?limit=50')
      .then((r) => {
        setItems(r.data);
        // Opening this page counts as reading everything.
        if (r.unreadCount > 0) api('/notifications/read-all', { method: 'PATCH' }).then(() => setUnread(0)).catch(() => {});
      })
      .catch(() => setItems([]));
  }, [setUnread]);

  // New notifications appear at the top while the page is open.
  useEffect(() => {
    if (!socket) return undefined;
    const onNew = (n) => {
      setItems((list) => [{ ...n, read: false }, ...(list || [])]);
      api(`/notifications/${n._id}/read`, { method: 'PATCH' }).then(() => setUnread(0)).catch(() => {});
    };
    socket.on('notification:new', onNew);
    return () => socket.off('notification:new', onNew);
  }, [socket, setUnread]);

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Alerts</h1>
          <p className="page-sub">New followers, subscribers, likes, comments and payouts.</p>
        </div>
      </div>

      {items === null && <p className="muted">Loading…</p>}
      {items?.length === 0 && (
        <div className="empty">
          <h2>Nothing yet</h2>
          <p>When someone follows, subscribes, likes or comments, you&rsquo;ll see it here straight away.</p>
        </div>
      )}
      <ul className="notes">
        {items?.map((n) => (
          <li key={n._id} className={`note ${n.read ? '' : 'unread'}`}>
            {!n.read && <span className="dot" aria-label="New" />}
            {n.actor && typeof n.actor === 'object' ? (
              <Link to={`/u/${n.actor.username}`}><Avatar user={n.actor} size={36} /></Link>
            ) : (
              <Avatar user={{ name: 'CreatorHub' }} size={36} />
            )}
            <p>{n.message}</p>
            <time dateTime={n.createdAt}>{timeAgo(n.createdAt)}</time>
          </li>
        ))}
      </ul>
    </>
  );
}
