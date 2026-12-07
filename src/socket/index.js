// Socket.io server: real-time chat, live notifications and online/offline status.
//
// How it works:
// 1. The client connects with its JWT:  io('http://localhost:5000', { auth: { token } })
// 2. We verify the token in io.use() before the connection is accepted.
// 3. Each socket joins a private room "user:<id>". To reach a user we emit to that room,
//    which reaches every tab or device they have open.
// 4. Online status lives in Redis, so it would still be correct with several server instances.
const { Server } = require('socket.io');
const { verifyToken } = require('../utils/token');
const { redis } = require('../config/redis');
const { clientUrl } = require('../config/env');

let io = null;

const userRoom = (userId) => `user:${userId}`;
const ONLINE_KEY = (userId) => `online:${userId}`;

async function isOnline(userId) {
  return (Number(await redis.get(ONLINE_KEY(userId))) || 0) > 0;
}

function initSocket(httpServer) {
  io = new Server(httpServer, { cors: { origin: clientUrl === '*' ? true : clientUrl } });

  // Authentication: reject the connection if the token is missing or invalid.
  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth?.token || socket.handshake.headers?.authorization?.replace('Bearer ', '');
      if (!token) return next(new Error('Authentication token missing'));
      socket.user = verifyToken(token); // { id, role }
      next();
    } catch {
      next(new Error('Invalid or expired token'));
    }
  });

  io.on('connection', async (socket) => {
    const userId = socket.user.id;
    socket.join(userRoom(userId));

    // A user can have several tabs open, so we count connections instead of using true/false.
    const connections = await redis.incr(ONLINE_KEY(userId));
    if (connections === 1) io.emit('presence:update', { userId, online: true });

    // Chat events are registered in their own file to keep this one short.
    require('./chatHandlers')(io, socket);

    // Ask whether some users are online: socket.emit('presence:check', [ids], (result) => ...)
    socket.on('presence:check', async (userIds, ack) => {
      if (!Array.isArray(userIds) || typeof ack !== 'function') return;
      const result = {};
      for (const id of userIds.slice(0, 100)) result[id] = await isOnline(id);
      ack(result);
    });

    socket.on('disconnect', async () => {
      const left = await redis.decr(ONLINE_KEY(userId));
      if (left <= 0) {
        await redis.del(ONLINE_KEY(userId));
        io.emit('presence:update', { userId, online: false });
      }
    });
  });

  return io;
}

// Lets services (notifications, chat) send events without importing the server.
function emitToUser(userId, event, payload) {
  if (io) io.to(userRoom(userId.toString())).emit(event, payload);
}

module.exports = { initSocket, emitToUser, isOnline };
