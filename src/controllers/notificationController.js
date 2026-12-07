// Saved notifications (live ones arrive on the socket as "notification:new").
const Notification = require('../models/Notification');
const asyncHandler = require('../utils/asyncHandler');
const paginate = require('../utils/paginate');

// GET /api/notifications?page=1&unread=true
exports.list = asyncHandler(async (req, res) => {
  const { page, limit, skip } = paginate(req.query, 20);
  const filter = { user: req.user._id };
  if (req.query.unread === 'true') filter.read = false;
  const [items, unreadCount] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate('actor', 'name username avatarUrl'),
    Notification.countDocuments({ user: req.user._id, read: false }),
  ]);
  res.json({ success: true, page, limit, unreadCount, data: items });
});

// PATCH /api/notifications/:id/read
exports.markOne = asyncHandler(async (req, res) => {
  // Filtering by user too means nobody can mark someone else's notification.
  await Notification.updateOne({ _id: req.params.id, user: req.user._id }, { read: true });
  res.json({ success: true });
});

// PATCH /api/notifications/read-all
exports.markAll = asyncHandler(async (req, res) => {
  const result = await Notification.updateMany({ user: req.user._id, read: false }, { read: true });
  res.json({ success: true, data: { marked: result.modifiedCount } });
});
