// Chat logic shared by the REST API and the Socket.io events.
const mongoose = require('mongoose');
const Message = require('../models/Message');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const { canMessage } = require('./accessService');
const { emitToUser } = require('../socket');

async function sendMessage(fromId, toId, rawText) {
  const text = typeof rawText === 'string' ? rawText.trim() : '';
  if (!text) throw new AppError('Message cannot be empty', 400);
  if (text.length > 2000) throw new AppError('Message is too long (max 2000 characters)', 400);
  if (!mongoose.isValidObjectId(toId)) throw new AppError('Invalid user id', 400);
  if (fromId.toString() === toId.toString()) throw new AppError('You cannot message yourself', 400);

  const recipient = await User.exists({ _id: toId });
  if (!recipient) throw new AppError('User not found', 404);
  if (!(await canMessage(fromId, toId))) {
    throw new AppError('You can only message a creator you are subscribed to (or a fan subscribed to you)', 403);
  }

  const message = await Message.create({
    conversationId: Message.conversationIdFor(fromId, toId),
    from: fromId,
    to: toId,
    text,
  });

  const payload = message.toJSON();
  emitToUser(toId, 'chat:message', payload); // the receiver sees it instantly
  emitToUser(fromId, 'chat:message', payload); // the sender's other tabs/devices stay in sync
  return message;
}

// Messages newest first, paged with a "before" timestamp (better than page numbers for chat,
// because new messages keep arriving and would shift page numbers).
async function getMessages(userId, otherId, { before, limit = 30 }) {
  if (!mongoose.isValidObjectId(otherId)) throw new AppError('Invalid user id', 400);
  const query = { conversationId: Message.conversationIdFor(userId, otherId) };
  if (before) {
    const date = new Date(before);
    if (Number.isNaN(date.getTime())) throw new AppError('"before" must be a valid date', 400);
    query.createdAt = { $lt: date };
  }
  return Message.find(query).sort({ createdAt: -1 }).limit(Math.min(Number(limit) || 30, 100));
}

async function markRead(userId, otherId) {
  const result = await Message.updateMany(
    { conversationId: Message.conversationIdFor(userId, otherId), to: userId, readAt: null },
    { $set: { readAt: new Date() } }
  );
  if (result.modifiedCount) emitToUser(otherId, 'chat:read', { by: userId.toString(), at: new Date() });
  return result.modifiedCount;
}

// Inbox: the latest message of each conversation plus the unread count, using one aggregation.
async function getConversations(userId) {
  const me = new mongoose.Types.ObjectId(userId.toString());
  return Message.aggregate([
    { $match: { $or: [{ from: me }, { to: me }] } },
    { $sort: { createdAt: -1 } },
    {
      $group: {
        _id: '$conversationId',
        lastMessage: { $first: '$$ROOT' },
        unread: { $sum: { $cond: [{ $and: [{ $eq: ['$to', me] }, { $eq: ['$readAt', null] }] }, 1, 0] } },
      },
    },
    { $sort: { 'lastMessage.createdAt': -1 } },
    { $limit: 50 },
    { $addFields: { otherUser: { $cond: [{ $eq: ['$lastMessage.from', me] }, '$lastMessage.to', '$lastMessage.from'] } } },
    { $lookup: { from: 'users', localField: 'otherUser', foreignField: '_id', as: 'otherUser' } },
    { $unwind: '$otherUser' },
    {
      $project: {
        _id: 0,
        conversationId: '$_id',
        unread: 1,
        lastMessage: { text: 1, from: 1, createdAt: 1, readAt: 1 },
        otherUser: { _id: 1, name: 1, username: 1, avatarUrl: 1, role: 1 },
      },
    },
  ]);
}

module.exports = { sendMessage, getMessages, markRead, getConversations };
