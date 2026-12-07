import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import PostCard from '../components/PostCard';

const LIMIT = 10;

export default function Feed() {
  const { user } = useAuth();
  const [posts, setPosts] = useState(null);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async (p = 1) => {
    try {
      const r = await api(`/feed?page=${p}&limit=${LIMIT}`);
      setPosts((prev) => (p === 1 ? r.data : [...(prev || []), ...r.data]));
      setHasMore(r.data.length === LIMIT);
      setPage(p);
    } catch (err) {
      setError(err.message);
      setPosts((prev) => prev || []);
    }
  }, []);

  useEffect(() => { load(1); }, [load]);

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Your feed</h1>
          <p className="page-sub">New posts from creators you follow and subscribe to.</p>
        </div>
        {user.role === 'creator' && <Link to="/new" className="btn">New post</Link>}
      </div>

      {error && <p className="form-error">{error}</p>}
      {posts === null && <p className="muted">Loading your feed…</p>}

      {posts?.length === 0 && (
        <div className="empty">
          <h2>Your feed is empty</h2>
          <p>Follow a few creators and their posts will show up here. Subscribe to see the ones they keep for subscribers.</p>
          <Link to="/explore" className="btn">Find creators</Link>
        </div>
      )}

      <div className="post-list">
        {posts?.map((post) => (
          <PostCard
            key={post._id}
            post={post}
            onChanged={() => load(1)}
            onDeleted={(id) => setPosts((list) => list.filter((p) => p._id !== id))}
          />
        ))}
      </div>

      {hasMore && (
        <div className="load-more">
          <button type="button" className="btn btn-ghost" onClick={() => load(page + 1)}>Load older posts</button>
        </div>
      )}
    </>
  );
}
