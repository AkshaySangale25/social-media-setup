/* global io */
// Browser side of the Socket.io test page.
const $ = (id) => document.getElementById(id);
let socket = null;
let typingTimer = null;

function log(label, data) {
  const line = `[${new Date().toLocaleTimeString()}] ${label}${data ? ' ' + JSON.stringify(data) : ''}\n`;
  $('log').textContent += line;
  $('log').scrollTop = $('log').scrollHeight;
}

$('connect').onclick = () => {
  if (socket) socket.disconnect();
  socket = io({ auth: { token: $('token').value.trim() } });

  socket.on('connect', () => { $('status').textContent = 'Connected'; log('connected', { socketId: socket.id }); });
  socket.on('connect_error', (err) => { $('status').textContent = 'Error'; log('connect_error', { message: err.message }); });
  socket.on('disconnect', () => { $('status').textContent = 'Disconnected'; log('disconnected'); });

  socket.on('chat:message', (m) => log('chat:message', { from: m.from, text: m.text }));
  socket.on('chat:typing', (t) => log('chat:typing', t));
  socket.on('chat:read', (r) => log('chat:read', r));
  socket.on('notification:new', (n) => log('notification:new', { type: n.type, message: n.message }));
  socket.on('presence:update', (p) => log('presence:update', p));
};

$('send').onclick = () => {
  if (!socket) return log('connect first');
  socket.emit('chat:send', { to: $('to').value.trim(), text: $('text').value }, (res) => {
    log(res.ok ? 'sent' : 'send failed', res.ok ? { text: res.message.text } : { error: res.error });
    if (res.ok) $('text').value = '';
  });
};

// Send "typing" while the user types, and "stopped typing" after 1.5 seconds of no keys.
$('text').addEventListener('input', () => {
  if (!socket || !$('to').value.trim()) return;
  socket.emit('chat:typing', { to: $('to').value.trim(), isTyping: true });
  clearTimeout(typingTimer);
  typingTimer = setTimeout(() => socket.emit('chat:typing', { to: $('to').value.trim(), isTyping: false }), 1500);
});

$('text').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('send').click(); });
