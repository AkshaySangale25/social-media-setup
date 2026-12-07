// REST endpoints for chat. Real apps send messages over Socket.io (see src/socket/chatHandlers.js);
// these routes load history and also let you test chat from Postman.
const asyncHandler = require('../utils/asyncHandler');
const chatService = require('../services/chatService');

// GET /api/chat/conversations
exports.getConversations = asyncHandler(async (req, res) => {
  res.json({ success: true, data: await chatService.getConversations(req.user._id) });
});

// GET /api/chat/:userId/messages?before=<ISO date>&limit=30
exports.getMessages = asyncHandler(async (req, res) => {
  const messages = await chatService.getMessages(req.user._id, req.params.userId, req.query);
  res.json({ success: true, data: messages });
});

// POST /api/chat/:userId/messages  body: { text }
exports.sendMessage = asyncHandler(async (req, res) => {
  const message = await chatService.sendMessage(req.user._id, req.params.userId, req.body.text);
  res.status(201).json({ success: true, data: message });
});

// PATCH /api/chat/:userId/read
exports.markRead = asyncHandler(async (req, res) => {
  const count = await chatService.markRead(req.user._id, req.params.userId);
  res.json({ success: true, data: { markedRead: count } });
});
