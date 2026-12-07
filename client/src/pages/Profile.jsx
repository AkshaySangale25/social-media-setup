import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, rupees } from '../api';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { useToast } from '../context/ToastContext';
import Avatar from '../components/Avatar';
import Icon from '../components/Icon';
import PostCard from '../components/PostCard';

export default function Profile() {
  const { username } = useParams();
  const { user: me, wallet, refresh } = useAuth();
  const { online, checkPresence, socket } = useSocket();
  const toast = useToast();
  const navigate = useNavigate();
  const [profile, setProfile] = useState(null);
  const [posts, setPosts] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await api(`/users/${username}`);
      setProfile(r.data);
      const p = await api(`/users/${r.data.user._id}/posts?limit=30`);
      setPosts(p.data);
    } catch {
      setNotFound(true);
    }
  }, [username]);

  useEffect(() => {
    setProfile(null);
    setPosts(null);
    setNotFound(false);
    load();
  }, [load]);

  const userId = profile?.user._id;
  useEffect(() => {
    if (userId) checkPresence([userId]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, socket]);

  if (notFound) {
    return (
      <div className="empty">
        <h2>@{username} doesn&rsquo;t exist</h2>
        <p>Check the spelling, or find someone else to follow.</p>
        <Link to="/explore" className="btn">Discover creators</Link>
      </div>
    );
  }
  if (!profile) return <p className="muted">Loading profile…</p>;

  const { user, isFollowing, isSubscribed } = profile;
  const isMe = user._id === me._id;
  const isCreator = user.role === 'creator';

  const follow = async () => {
    setBusy(true);
    try {
      await api(`/users/${user._id}/follow`, { method: isFollowing ? 'DELETE' : 'POST' });
      setProfile((p) => ({
        ...p,
        isFollowing: !isFollowing,
        user: { ...p.user, followersCount: p.user.followersCount + (isFollowing ? -1 : 1) },
      }));
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const subscribe = async () => {
    if (wallet && wallet.balance < user.subscriptionPrice) {
      toast(`You need ${rupees(user.subscriptionPrice)} in your wallet. Add money first.`, 'error');
      navigate('/wallet');
      return;
    }
    setBusy(true);
    try {
      await api(`/subscriptions/${user._id}`, { method: 'POST' });
      toast(`Subscribed to ${user.name}`, 'success');
      await Promise.all([refresh(), load()]);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <section className="profile-top">
        <Avatar user={user} size={104} online={isMe ? undefined : !!online[user._id]} />
        <div>
          <h1 className="profile-name">{user.name}</h1>
          <p className="profile-handle">@{user.username} · {isCreator ? 'Creator' : 'Fan'}</p>
        </div>
      </section>

      {user.bio && <p className="profile-bio">{user.bio}</p>}

      <ul className="stats">
        <li><strong>{user.followersCount}</strong><span>Followers</span></li>
        <li><strong>{user.followingCount}</strong><span>Following</span></li>
        {isCreator && <li><strong>{user.subscribersCount}</strong><span>Subscribers</span></li>}
      </ul>

      <div className="profile-actions">
        {isMe ? (
          <Link to="/settings" className="btn btn-ghost">Edit profile</Link>
        ) : (
          <>
            {isCreator && user.subscriptionPrice > 0 && (
              isSubscribed ? (
                <>
                  <span className="sub-status"><Icon name="lock" size={15} /> Subscribed</span>
                  <button type="button" className="btn btn-ghost" onClick={subscribe} disabled={busy}>
                    Renew for {rupees(user.subscriptionPrice)}
                  </button>
                </>
              ) : (
                <button type="button" className="btn btn-money" onClick={subscribe} disabled={busy}>
                  Subscribe for {rupees(user.subscriptionPrice)}/month
                </button>
              )
            )}
            <button type="button" className={`btn ${isFollowing ? 'btn-ghost' : ''}`} onClick={follow} disabled={busy}>
              {isFollowing ? 'Following' : 'Follow'}
            </button>
            {isSubscribed && (
              <Link to={`/chat/${user._id}`} state={{ other: user }} className="btn btn-ghost">
                <Icon name="chat" size={18} /> Message
              </Link>
            )}
          </>
        )}
      </div>

      {posts === null && <p className="muted">Loading posts…</p>}
      {posts?.length === 0 && (
        <div className="empty">
          <h2>{isMe ? 'You haven’t posted yet' : 'No posts yet'}</h2>
          <p>{isMe && isCreator ? 'Share your first photo. Make it free to attract followers, or keep it for subscribers.' : 'Check back soon.'}</p>
          {isMe && isCreator && <Link to="/new" className="btn">Create a post</Link>}
        </div>
      )}
      <div className="post-list">
        {posts?.map((post) => (
          <PostCard
            key={post._id}
            post={post}
            onChanged={load}
            onDeleted={(id) => setPosts((list) => list.filter((p) => p._id !== id))}
          />
        ))}
      </div>
    </>
  );
}
