// Socket.io chat events.
// Every event takes an optional "ack" callback so the client knows if it worked:
//   socket.emit('chat:send', { to, text }, (res) => console.log(res))
const chatService = require('../services/chatService');
const { emitToUser } = require('./index');

module.exports = (io, socket) => {
  const userId = socket.user.id;
  const reply = (ack, data) => typeof ack === 'function' && ack(data);

  socket.on('chat:send', async ({ to, text } = {}, ack) => {
    try {
      const message = await chatService.sendMessage(userId, to, text);
      reply(ack, { ok: true, message });
    } catch (err) {
      reply(ack, { ok: false, error: err.message });
    }
  });

  // "typing..." indicator. Not saved anywhere, just forwarded.
  socket.on('chat:typing', ({ to, isTyping } = {}) => {
    if (to) emitToUser(to, 'chat:typing', { from: userId, isTyping: !!isTyping });
  });

  socket.on('chat:read', async ({ withUser } = {}, ack) => {
    try {
      const count = await chatService.markRead(userId, withUser);
      reply(ack, { ok: true, count });
    } catch (err) {
      reply(ack, { ok: false, error: err.message });
    }
  });
};
