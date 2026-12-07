// Redis caching helpers.
//
// Pattern used: "cache-aside"
//   1. Try Redis first.
//   2. On a miss, read MongoDB, then store the result in Redis with an expiry (TTL).
//   3. When the data changes, delete the cached key so the next read is fresh.
const { redis, deleteByPattern } = require('../config/redis');
const Post = require('../models/Post');

const FEED_TTL_SECONDS = 60;
const LIKES_TTL_SECONDS = 60 * 60;

const feedKey = (userId, page, limit) => `feed:${userId}:${page}:${limit}`;
const likesKey = (postId) => `post:likes:${postId}`;

// ---- Feed cache ----
async function getCachedFeed(userId, page, limit) {
  const raw = await redis.get(feedKey(userId, page, limit));
  return raw ? JSON.parse(raw) : null;
}

async function setCachedFeed(userId, page, limit, data) {
  await redis.set(feedKey(userId, page, limit), JSON.stringify(data), 'EX', FEED_TTL_SECONDS);
}

// Called when what a user should see changes (follow, unfollow, subscribe).
async function clearFeed(userId) {
  await deleteByPattern(`feed:${userId}:*`);
}

// ---- Like counters ----
// Reads come from Redis. MongoDB (Post.likesCount) stays the source of truth, so a Redis
// restart loses nothing: the counter is simply rebuilt on the next read.
async function getLikeCount(postId) {
  const cached = await redis.get(likesKey(postId));
  if (cached !== null) return Number(cached);
  const post = await Post.findById(postId).select('likesCount');
  const count = post ? post.likesCount : 0;
  await redis.set(likesKey(postId), count, 'EX', LIKES_TTL_SECONDS);
  return count;
}

// INCRBY is atomic in Redis, so many likes at once never lose a count.
// We only change the counter if it is already cached; otherwise the next read rebuilds it.
async function changeLikeCount(postId, delta) {
  const key = likesKey(postId);
  if (await redis.exists(key)) {
    const value = await redis.incrby(key, delta);
    if (value < 0) await redis.set(key, 0, 'EX', LIKES_TTL_SECONDS);
  }
}

// Replace likesCount on many posts with the Redis values in one round trip.
async function attachLikeCounts(posts) {
  if (!posts.length) return posts;
  const values = await redis.mget(posts.map((p) => likesKey(p._id)));
  return posts.map((p, i) => (values[i] !== null ? { ...p, likesCount: Number(values[i]) } : p));
}

module.exports = { getCachedFeed, setCachedFeed, clearFeed, getLikeCount, changeLikeCount, attachLikeCounts };
