// Subscribe to a creator, list my subscriptions, list my subscribers.
const mongoose = require('mongoose');
const Subscription = require('../models/Subscription');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const paginate = require('../utils/paginate');
const subscriptionService = require('../services/subscriptionService');

// POST /api/subscriptions/:creatorId   (pays from the wallet; renews if already subscribed)
exports.subscribe = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.creatorId)) throw new AppError('Invalid creator id', 400);
  const { subscription, payment } = await subscriptionService.subscribe(req.user._id, req.params.creatorId);
  res.status(201).json({
    success: true,
    data: {
      subscription,
      paidRupees: subscription.lastPricePaid / 100,
      walletBalanceRupees: payment.fanWallet.balance / 100,
    },
  });
});

// GET /api/subscriptions?active=true   (creators I subscribe to)
exports.mySubscriptions = asyncHandler(async (req, res) => {
  const { page, limit, skip } = paginate(req.query, 20);
  const filter = { fan: req.user._id };
  if (req.query.active === 'true') filter.expiresAt = { $gt: new Date() };
  const subs = await Subscription.find(filter)
    .sort({ expiresAt: -1 })
    .skip(skip)
    .limit(limit)
    .populate('creator', 'name username avatarUrl subscriptionPrice');
  res.json({ success: true, page, limit, data: subs });
});

// GET /api/subscriptions/subscribers   (creators only: my active subscribers)
exports.mySubscribers = asyncHandler(async (req, res) => {
  const { page, limit, skip } = paginate(req.query, 20);
  const filter = { creator: req.user._id, expiresAt: { $gt: new Date() } };
  const [subs, total] = await Promise.all([
    Subscription.find(filter).sort({ startedAt: -1 }).skip(skip).limit(limit).populate('fan', 'name username avatarUrl'),
    Subscription.countDocuments(filter),
  ]);
  res.json({ success: true, page, limit, total, data: subs });
});
