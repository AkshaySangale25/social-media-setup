import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, rupees } from '../api';
import Avatar from '../components/Avatar';
import Icon from '../components/Icon';

export default function Explore() {
  const [q, setQ] = useState('');
  const [creators, setCreators] = useState(null);

  // Wait 300 ms after the last key press before searching, so we don't call the API on every letter.
  useEffect(() => {
    const t = setTimeout(() => {
      api(`/users?role=creator&limit=30&q=${encodeURIComponent(q)}`)
        .then((r) => setCreators(r.data))
        .catch(() => setCreators([]));
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Discover creators</h1>
          <p className="page-sub">Follow for free. Subscribe to unlock their private posts and chat.</p>
        </div>
      </div>

      <label className="search">
        <Icon name="explore" />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or username" aria-label="Search creators" />
      </label>

      {creators === null && <p className="muted">Loading creators…</p>}
      {creators?.length === 0 && (
        <div className="empty">
          <h2>No creators found</h2>
          <p>{q ? 'Try a different name or username.' : 'Nobody has signed up as a creator yet. Create a creator account to post the first photo.'}</p>
        </div>
      )}

      <ul className="creator-rows">
        {creators?.map((c) => (
          <li key={c._id}>
            <Link to={`/u/${c.username}`} className="creator-row">
              <Avatar user={c} size={52} />
              <div className="who">
                <strong>{c.name}</strong>
                <small>@{c.username} · {c.followersCount} followers · {c.subscribersCount} subscribers</small>
                {c.bio && <p>{c.bio}</p>}
              </div>
              {c.subscriptionPrice > 0 && (
                <span className="price">{rupees(c.subscriptionPrice)}<small>/mo</small></span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
