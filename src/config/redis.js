// One shared Redis connection for the whole app.
// Redis is used for: feed caching, fast like counters, and the list of online users.
const Redis = require('ioredis');
const { redisUrl } = require('./env');

const redis = new Redis(redisUrl, {
  maxRetriesPerRequest: 3,
  lazyConnect: true, // we connect explicitly in server.js so startup errors are clear
});

redis.on('error', (err) => console.error('Redis error:', err.message));

async function connectRedis() {
  await redis.connect();
  console.log('Redis connected');
}

// Small helper: delete every key that matches a pattern (e.g. "feed:123:*").
// SCAN is used instead of KEYS so Redis is never blocked on large data.
async function deleteByPattern(pattern) {
  let cursor = '0';
  do {
    const [next, keys] = await redis.scan(cursor, 'MATCH', pattern, 'COUNT', 100);
    cursor = next;
    if (keys.length) await redis.del(...keys);
  } while (cursor !== '0');
}

module.exports = { redis, connectRedis, deleteByPattern };
