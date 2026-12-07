// Decides who can see locked ("subscribers") content and who can message whom.
const Subscription = require('../models/Subscription');
const Like = require('../models/Like');

const idStr = (v) => (v && v._id ? v._id.toString() : v.toString());

// Returns a Set of creator ids that this viewer has an ACTIVE subscription to.
// One query for a whole page of posts, instead of one query per post.
async function activeSubscriptionSet(viewerId, creatorIds) {
  if (!viewerId || !creatorIds.length) return new Set();
  const subs = await Subscription.find({
    fan: viewerId,
    creator: { $in: creatorIds },
    expiresAt: { $gt: new Date() },
  }).select('creator');
  return new Set(subs.map((s) => s.creator.toString()));
}

async function hasActiveSubscription(fanId, creatorId) {
  return !!(await Subscription.exists({ fan: fanId, creator: creatorId, expiresAt: { $gt: new Date() } }));
}

function canViewPost(post, viewer, subscribedSet) {
  if (post.visibility === 'free') return true;
  if (!viewer) return false;
  const creatorId = idStr(post.creator);
  return creatorId === viewer._id.toString() || subscribedSet.has(creatorId);
}

/**
 * Prepares posts for a viewer:
 *  - locked posts keep their caption (a teaser) but the image URL is removed
 *  - adds "locked" and "likedByMe" so the app knows what to show
 */
async function presentPosts(posts, viewer) {
  const creatorIds = [...new Set(posts.map((p) => idStr(p.creator)))];
  const subscribed = await activeSubscriptionSet(viewer?._id, creatorIds);

  let likedSet = new Set();
  if (viewer && posts.length) {
    const likes = await Like.find({ user: viewer._id, post: { $in: posts.map((p) => p._id) } }).select('post');
    likedSet = new Set(likes.map((l) => l.post.toString()));
  }

  return posts.map((p) => {
    const obj = typeof p.toObject === 'function' ? p.toObject() : { ...p };
    delete obj.__v;
    const visible = canViewPost(p, viewer, subscribed);
    obj.locked = !visible;
    if (!visible) obj.mediaUrl = null;
    obj.likedByMe = likedSet.has(p._id.toString());
    return obj;
  });
}

/**
 * Chat rule: two people can message each other only if one of them has an active
 * subscription to the other. This protects creators from spam and makes chat a paid perk.
 */
async function canMessage(userAId, userBId) {
  return !!(await Subscription.exists({
    $or: [
      { fan: userAId, creator: userBId },
      { fan: userBId, creator: userAId },
    ],
    expiresAt: { $gt: new Date() },
  }));
}

module.exports = { activeSubscriptionSet, hasActiveSubscription, canViewPost, presentPosts, canMessage };
