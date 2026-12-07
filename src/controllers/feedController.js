// GET /api/feed?page=1&limit=10
// Posts from creators you follow or subscribe to (plus your own), newest first, cached in Redis.
const Post = require('../models/Post');
const Follow = require('../models/Follow');
const Subscription = require('../models/Subscription');
const asyncHandler = require('../utils/asyncHandler');
const paginate = require('../utils/paginate');
const { getCachedFeed, setCachedFeed } = require('../services/cacheService');
const { presentWithCounts } = require('./postController');

exports.getFeed = asyncHandler(async (req, res) => {
  const { page, limit, skip } = paginate(req.query);
  const userId = req.user._id;

  // 1. Redis first. A cache hit skips every MongoDB query below.
  const cached = await getCachedFeed(userId, page, limit);
  if (cached) return res.json({ success: true, cached: true, page, limit, data: cached });

  // 2. Cache miss: work out whose posts to show.
  const [follows, subs] = await Promise.all([
    Follow.find({ follower: userId }).select('following'),
    Subscription.find({ fan: userId, expiresAt: { $gt: new Date() } }).select('creator'),
  ]);
  const creatorIds = [userId, ...follows.map((f) => f.following), ...subs.map((s) => s.creator)];

  const posts = await Post.find({ creator: { $in: creatorIds } })
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit)
    .populate('creator', 'name username avatarUrl subscriptionPrice');

  const data = await presentWithCounts(posts, req.user);

  // 3. Save for 60 seconds. New posts show up within a minute; follow/subscribe clears it at once.
  await setCachedFeed(userId, page, limit, data);
  res.json({ success: true, cached: false, page, limit, data });
});
