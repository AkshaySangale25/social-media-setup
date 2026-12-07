// Subscribing to a creator: lock -> check -> pay -> save subscription -> notify.
const mongoose = require('mongoose');
const User = require('../models/User');
const Subscription = require('../models/Subscription');
const AppError = require('../utils/AppError');
const { redis } = require('../config/redis');
const { subscriptionDays, platformFeePercent } = require('../config/env');
const walletService = require('./walletService');
const { notify } = require('./notificationService');
const { clearFeed } = require('./cacheService');
const { sendMail } = require('../config/mailer');

const DAY_MS = 24 * 60 * 60 * 1000;

async function subscribe(fanId, creatorId) {
  if (fanId.toString() === creatorId.toString()) throw new AppError('You cannot subscribe to yourself', 400);

  const creator = await User.findById(creatorId);
  if (!creator || creator.role !== 'creator') throw new AppError('Creator not found', 404);
  if (!creator.subscriptionPrice) throw new AppError('This creator has not opened subscriptions yet', 400);

  // Redis lock: if the fan double-clicks "Subscribe", the second request is rejected
  // instead of charging twice. NX = only set if it does not exist; EX 15 = auto-expire in 15s.
  const lockKey = `lock:subscribe:${fanId}:${creatorId}`;
  const gotLock = await redis.set(lockKey, '1', 'EX', 15, 'NX');
  if (!gotLock) throw new AppError('Your subscription is already being processed', 409);

  try {
    const existing = await Subscription.findOne({ fan: fanId, creator: creatorId });
    const isRenewal = !!existing;
    const wasActive = existing && existing.expiresAt > new Date();
    const subscriptionId = existing ? existing._id : new mongoose.Types.ObjectId();
    const price = creator.subscriptionPrice;

    const payment = await walletService.paySubscription({
      fanId, creatorId, price, feePercent: platformFeePercent, subscriptionId,
    });

    // Renewing early adds 30 days to the current end date, so the fan never loses paid days.
    const base = wasActive ? existing.expiresAt.getTime() : Date.now();
    const expiresAt = new Date(base + subscriptionDays * DAY_MS);

    const subscription = await Subscription.findOneAndUpdate(
      { fan: fanId, creator: creatorId },
      {
        $set: { lastPricePaid: price, expiresAt, ...(wasActive ? {} : { startedAt: new Date() }) },
        $inc: { totalPaid: price },
        $setOnInsert: { _id: subscriptionId },
      },
      { new: true, upsert: true, setDefaultsOnInsert: false }
    );

    if (!wasActive) await User.updateOne({ _id: creatorId }, { $inc: { subscribersCount: 1 } });
    await clearFeed(fanId); // locked posts from this creator are now unlocked in the fan's feed

    const fan = await User.findById(fanId).select('name username');
    await notify({
      user: creatorId, actor: fanId, type: 'new_subscriber',
      message: `${fan.name} (@${fan.username}) ${isRenewal ? 'renewed their' : 'started a'} subscription`,
    });
    sendMail({
      to: creator.email,
      subject: 'You have a new subscriber on CreatorHub',
      text: `${fan.name} (@${fan.username}) subscribed to you. You earned ₹${payment.creatorShare / 100}.`,
    });

    return { subscription, payment };
  } finally {
    await redis.del(lockKey);
  }
}

module.exports = { subscribe };
