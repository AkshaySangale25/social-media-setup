// Profiles, profile updates, creator pricing, and follow / unfollow.
const mongoose = require('mongoose');
const User = require('../models/User');
const Post = require('../models/Post');
const Follow = require('../models/Follow');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const paginate = require('../utils/paginate');
const { rupeesToPaise } = require('../utils/money');
const { hasActiveSubscription, presentPosts } = require('../services/accessService');
const { attachLikeCounts, clearFeed } = require('../services/cacheService');
const { notify } = require('../services/notificationService');

// GET /api/users?role=creator&q=riya&page=1   (discover people; public)
exports.searchUsers = asyncHandler(async (req, res) => {
  const { page, limit, skip } = paginate(req.query, 20);
  const filter = {};
  if (req.query.role === 'creator' || req.query.role === 'fan') filter.role = req.query.role;
  if (req.query.q) {
    // Escape regex characters so a search like "a.b" or "(" can't break or slow the query.
    const safe = String(req.query.q).trim().slice(0, 50).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [{ username: new RegExp(safe, 'i') }, { name: new RegExp(safe, 'i') }];
  }
  if (req.user) filter._id = { $ne: req.user._id }; // don't suggest yourself
  const users = await User.find(filter).sort({ subscribersCount: -1, followersCount: -1 }).skip(skip).limit(limit);
  res.json({ success: true, page, limit, data: users });
});

// GET /api/users/:username  (public; extra fields when logged in)
exports.getProfile = asyncHandler(async (req, res) => {
  const user = await User.findOne({ username: req.params.username.toLowerCase() });
  if (!user) throw new AppError('User not found', 404);

  const data = { user };
  if (req.user && !req.user._id.equals(user._id)) {
    data.isFollowing = !!(await Follow.exists({ follower: req.user._id, following: user._id }));
    data.isSubscribed = user.role === 'creator' ? await hasActiveSubscription(req.user._id, user._id) : false;
  }
  res.json({ success: true, data });
});

// PATCH /api/users/me  (multipart form: name, bio, avatar file)
exports.updateMe = asyncHandler(async (req, res) => {
  const updates = {};
  if (req.body.name !== undefined) updates.name = req.body.name;
  if (req.body.bio !== undefined) updates.bio = req.body.bio;
  if (req.file) updates.avatarUrl = `/uploads/${req.file.filename}`;

  const user = await User.findByIdAndUpdate(req.user._id, updates, { new: true, runValidators: true });
  res.json({ success: true, data: { user } });
});

// PATCH /api/users/me/subscription-price  (creators only) body: { price: 199 }  (rupees)
exports.setSubscriptionPrice = asyncHandler(async (req, res) => {
  const price = rupeesToPaise(req.body.price);
  if (price < 1000 || price > 1000000) throw new AppError('Price must be between ₹10 and ₹10,000', 400);
  const user = await User.findByIdAndUpdate(req.user._id, { subscriptionPrice: price }, { new: true });
  res.json({ success: true, data: { user } });
});

// POST /api/users/:id/follow
exports.follow = asyncHandler(async (req, res) => {
  const targetId = req.params.id;
  if (!mongoose.isValidObjectId(targetId)) throw new AppError('Invalid user id', 400);
  if (req.user._id.equals(targetId)) throw new AppError('You cannot follow yourself', 400);
  if (!(await User.exists({ _id: targetId }))) throw new AppError('User not found', 404);

  try {
    await Follow.create({ follower: req.user._id, following: targetId });
  } catch (err) {
    if (err.code === 11000) return res.json({ success: true, message: 'Already following' });
    throw err;
  }

  // Counters only change when a new Follow row was really created.
  await User.updateOne({ _id: targetId }, { $inc: { followersCount: 1 } });
  await User.updateOne({ _id: req.user._id }, { $inc: { followingCount: 1 } });
  await clearFeed(req.user._id);
  await notify({ user: targetId, actor: req.user._id, type: 'new_follower', message: `${req.user.name} started following you` });

  res.status(201).json({ success: true, message: 'Followed' });
});

// DELETE /api/users/:id/follow
exports.unfollow = asyncHandler(async (req, res) => {
  const targetId = req.params.id;
  if (!mongoose.isValidObjectId(targetId)) throw new AppError('Invalid user id', 400);
  const removed = await Follow.findOneAndDelete({ follower: req.user._id, following: targetId });
  if (removed) {
    await User.updateOne({ _id: targetId, followersCount: { $gt: 0 } }, { $inc: { followersCount: -1 } });
    await User.updateOne({ _id: req.user._id, followingCount: { $gt: 0 } }, { $inc: { followingCount: -1 } });
    await clearFeed(req.user._id);
  }
  res.json({ success: true, message: removed ? 'Unfollowed' : 'You were not following this user' });
});

// GET /api/users/:id/posts?page=1&limit=10  (public; locked posts are hidden for non-subscribers)
exports.getUserPosts = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new AppError('Invalid user id', 400);
  const { page, limit, skip } = paginate(req.query);
  const posts = await Post.find({ creator: req.params.id })
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit)
    .populate('creator', 'name username avatarUrl subscriptionPrice');
  const data = await attachLikeCounts(await presentPosts(posts, req.user));
  res.json({ success: true, page, limit, data });
});
