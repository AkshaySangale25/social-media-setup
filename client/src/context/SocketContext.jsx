// Opens one Socket.io connection while the user is logged in and shares it with every screen.
// It also keeps the unread-notification count and who is online.
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import { api } from '../api';

const SocketContext = createContext(null);

export function SocketProvider({ children }) {
  const { token, refresh } = useAuth();
  const toast = useToast();
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const [unread, setUnread] = useState(0);
  const [online, setOnline] = useState({});
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;

  useEffect(() => {
    if (!token) return undefined;

    // Same address as the page; Vite forwards /socket.io to the API in development.
    const s = io({ auth: { token } });
    setSocket(s);

    s.on('connect', () => setConnected(true));
    s.on('disconnect', () => setConnected(false));
    s.on('presence:update', ({ userId, online: isOnline }) => setOnline((o) => ({ ...o, [userId]: isOnline })));
    s.on('notification:new', (n) => {
      setUnread((c) => c + 1);
      toast(n.message);
      // Money may have moved (new subscriber earning, withdrawal), so refresh the wallet.
      if (n.type === 'new_subscriber' || n.type === 'withdrawal') refreshRef.current().catch(() => {});
    });

    api('/notifications?limit=1').then((r) => setUnread(r.unreadCount)).catch(() => {});

    return () => {
      s.disconnect();
      setSocket(null);
      setConnected(false);
    };
  }, [token, toast]);

  // Ask the server who is online among some users (used by chat and profiles).
  const checkPresence = (ids) => {
    if (!socket || !ids.length) return;
    socket.emit('presence:check', ids, (result) => setOnline((o) => ({ ...o, ...result })));
  };

  return (
    <SocketContext.Provider value={{ socket, connected, unread, setUnread, online, checkPresence }}>
      {children}
    </SocketContext.Provider>
  );
}

export const useSocket = () => useContext(SocketContext);
