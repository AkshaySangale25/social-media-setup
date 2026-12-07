// One post: creator line, photo (or the locked stub), likes and comments.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, timeAgo } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import Avatar from './Avatar';
import Icon from './Icon';
import LockedStub from './LockedStub';

export default function PostCard({ post, onChanged, onDeleted }) {
  const { user } = useAuth();
  const toast = useToast();
  const [liked, setLiked] = useState(post.likedByMe);
  const [likes, setLikes] = useState(post.likesCount);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [comments, setComments] = useState(null);
  const [commentCount, setCommentCount] = useState(post.commentsCount);
  const [text, setText] = useState('');
  const creator = post.creator;
  const isMine = creator._id === user._id;

  const toggleLike = async () => {
    // Update the screen first, then tell the server; undo if the server says no.
    const next = !liked;
    setLiked(next);
    setLikes((n) => n + (next ? 1 : -1));
    try {
      const r = await api(`/posts/${post._id}/like`, { method: next ? 'POST' : 'DELETE' });
      setLikes(r.data.likesCount);
    } catch (err) {
      setLiked(!next);
      setLikes((n) => n + (next ? -1 : 1));
      toast(err.message, 'error');
    }
  };

  const openComments = async () => {
    const open = !commentsOpen;
    setCommentsOpen(open);
    if (open && comments === null) {
      try {
        setComments((await api(`/posts/${post._id}/comments`)).data);
      } catch (err) {
        toast(err.message, 'error');
        setComments([]);
      }
    }
  };

  const addComment = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    try {
      const r = await api(`/posts/${post._id}/comments`, { method: 'POST', body: { text } });
      setComments((list) => [r.data, ...(list || [])]);
      setCommentCount((n) => n + 1);
      setText('');
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  const remove = async () => {
    if (!window.confirm('Delete this post? This cannot be undone.')) return;
    try {
      await api(`/posts/${post._id}`, { method: 'DELETE' });
      toast('Post deleted');
      onDeleted?.(post._id);
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  return (
    <article className="post">
      <header className="post-head">
        <Link to={`/u/${creator.username}`} className="post-author">
          <Avatar user={creator} size={38} />
          <span>
            <strong>{creator.name}</strong>
            <small>@{creator.username} · {timeAgo(post.createdAt)}</small>
          </span>
        </Link>
        {post.visibility === 'subscribers' && !post.locked && (
          <span className="tag" title="Only subscribers can see this post"><Icon name="lock" size={13} /> Subscribers</span>
        )}
        {isMine && (
          <button type="button" className="icon-btn" onClick={remove} aria-label="Delete post"><Icon name="trash" size={18} /></button>
        )}
      </header>

      <div className="post-media">
        {post.locked ? (
          <LockedStub creator={creator} onUnlocked={onChanged} />
        ) : (
          <img src={post.mediaUrl} alt={post.caption || `Photo by ${creator.name}`} loading="lazy" />
        )}
      </div>

      {post.caption && <p className="post-caption">{post.caption}</p>}

      {!post.locked && (
        <div className="post-actions">
          <button type="button" className={`act ${liked ? 'is-liked' : ''}`} onClick={toggleLike} aria-pressed={liked}>
            <Icon name="heart" filled={liked} /> {likes}
          </button>
          <button type="button" className="act" onClick={openComments} aria-expanded={commentsOpen}>
            <Icon name="comment" /> {commentCount}
          </button>
        </div>
      )}

      {commentsOpen && (
        <div className="comments">
          <form onSubmit={addComment} className="comment-form">
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Write a comment" maxLength={1000} aria-label="Write a comment" />
            <button type="submit" className="btn btn-small" disabled={!text.trim()}>Post</button>
          </form>
          {comments === null && <p className="muted">Loading comments…</p>}
          {comments?.length === 0 && <p className="muted">No comments yet. Start the conversation.</p>}
          {comments?.map((c) => (
            <div key={c._id} className="comment">
              <Avatar user={c.user} size={28} />
              <p><Link to={`/u/${c.user.username}`}><strong>{c.user.name}</strong></Link> {c.text}</p>
            </div>
          ))}
        </div>
      )}
    </article>
  );
}
