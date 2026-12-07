// Inbox on the left, live conversation on the right. Messages travel over Socket.io.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { api, timeAgo } from '../api';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { useToast } from '../context/ToastContext';
import Avatar from '../components/Avatar';
import Icon from '../components/Icon';

export default function Chat() {
  const { userId } = useParams();
  const location = useLocation();
  const { user: me } = useAuth();
  const { socket, online, checkPresence } = useSocket();
  const toast = useToast();
  const [convos, setConvos] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [typing, setTyping] = useState(false);
  const bottomRef = useRef(null);
  const typingTimer = useRef(null);
  const openRef = useRef(userId);
  openRef.current = userId;

  const loadConvos = useCallback(() => {
    api('/chat/conversations').then((r) => setConvos(r.data)).catch(() => setConvos([]));
  }, []);

  useEffect(() => { loadConvos(); }, [loadConvos]);

  // Who is on the other side: from the inbox, or passed in from their profile page.
  const other = convos?.find((c) => c.otherUser._id === userId)?.otherUser || location.state?.other || null;

  // Load the open conversation and mark it read.
  useEffect(() => {
    setMessages([]);
    setTyping(false);
    if (!userId) return;
    api(`/chat/${userId}/messages?limit=50`)
      .then((r) => setMessages(r.data.slice().reverse())) // API sends newest first; show oldest at the top
      .catch((err) => toast(err.message, 'error'));
    api(`/chat/${userId}/read`, { method: 'PATCH' }).then(loadConvos).catch(() => {});
  }, [userId, toast, loadConvos]);

  // Presence for everyone in the inbox.
  useEffect(() => {
    if (convos?.length) checkPresence(convos.map((c) => c.otherUser._id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [convos?.length, socket]);

  // Live events.
  useEffect(() => {
    if (!socket) return undefined;
    const onMessage = (m) => {
      const otherId = m.from === me._id ? m.to : m.from;
      if (otherId === openRef.current) {
        setMessages((list) => (list.some((x) => x._id === m._id) ? list : [...list, m]));
        if (m.from !== me._id) socket.emit('chat:read', { withUser: otherId });
        setTyping(false);
      }
      loadConvos();
    };
    const onTyping = ({ from, isTyping }) => {
      if (from === openRef.current) setTyping(isTyping);
    };
    socket.on('chat:message', onMessage);
    socket.on('chat:typing', onTyping);
    return () => {
      socket.off('chat:message', onMessage);
      socket.off('chat:typing', onTyping);
    };
  }, [socket, me._id, loadConvos]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' });
  }, [messages, typing]);

  const send = (e) => {
    e.preventDefault();
    const body = text.trim();
    if (!body || !userId) return;
    setText('');
    socket?.emit('chat:typing', { to: userId, isTyping: false });

    if (socket?.connected) {
      socket.emit('chat:send', { to: userId, text: body }, (res) => {
        if (!res.ok) {
          toast(res.error, 'error');
          setText(body);
        }
      });
    } else {
      // No live connection: fall back to the REST endpoint.
      api(`/chat/${userId}/messages`, { method: 'POST', body: { text: body } })
        .then((r) => setMessages((list) => [...list, r.data]))
        .catch((err) => { toast(err.message, 'error'); setText(body); });
    }
  };

  const onType = (e) => {
    setText(e.target.value);
    if (!socket || !userId) return;
    socket.emit('chat:typing', { to: userId, isTyping: true });
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => socket.emit('chat:typing', { to: userId, isTyping: false }), 1500);
  };

  return (
    <div className={`chat ${userId ? 'has-thread' : ''}`}>
      <aside className="convos">
        <h1>Messages</h1>
        {convos === null && <p className="muted">Loading…</p>}
        {convos?.length === 0 && (
          <p className="muted">
            No conversations yet. You can message a creator after you subscribe, and creators can message their subscribers.
          </p>
        )}
        {convos?.map((c) => (
          <Link key={c.conversationId} to={`/chat/${c.otherUser._id}`} className={`convo ${c.otherUser._id === userId ? 'active' : ''}`}>
            <Avatar user={c.otherUser} size={40} online={!!online[c.otherUser._id]} />
            <span className="who">
              <strong>{c.otherUser.name}</strong>
              <small>{c.lastMessage.from === me._id ? 'You: ' : ''}{c.lastMessage.text}</small>
            </span>
            {c.unread > 0 && <span className="badge">{c.unread}</span>}
          </Link>
        ))}
      </aside>

      <section className="thread">
        {userId ? (
          <>
            <header className="thread-head">
              <Link to="/chat" className="icon-btn thread-back" aria-label="Back to messages"><Icon name="back" /></Link>
              {other && <Avatar user={other} size={38} online={!!online[userId]} />}
              <div>
                <strong>{other?.name || 'Conversation'}</strong>
                <small>{online[userId] ? 'Online now' : other ? `@${other.username}` : ''}</small>
              </div>
            </header>
            <div className="messages">
              {messages.length === 0 && <p className="muted" style={{ textAlign: 'center' }}>Say hello. Messages appear here instantly.</p>}
              {messages.map((m) => (
                <div key={m._id} className={`bubble ${m.from === me._id ? 'mine' : ''}`}>
                  {m.text}
                  <time dateTime={m.createdAt}>{timeAgo(m.createdAt)}{m.from === me._id && m.readAt ? ' · Seen' : ''}</time>
                </div>
              ))}
              <div ref={bottomRef} />
            </div>
            <div className="typing" aria-live="polite">{typing ? `${other?.name?.split(' ')[0] || 'They'} is typing…` : ''}</div>
            <form className="composer" onSubmit={send}>
              <input value={text} onChange={onType} placeholder="Write a message" maxLength={2000} aria-label="Write a message" />
              <button type="submit" className="btn" disabled={!text.trim()} aria-label="Send"><Icon name="send" size={18} /></button>
            </form>
          </>
        ) : (
          <div className="thread-empty">
            <p>Choose a conversation to start chatting.</p>
          </div>
        )}
      </section>
    </div>
  );
}
