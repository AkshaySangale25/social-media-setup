// Entry point: connect MongoDB and Redis, then start HTTP + Socket.io on the same port.
const http = require('http');
const { port } = require('./config/env');
const connectDB = require('./config/db');
const { connectRedis, redis } = require('./config/redis');
const app = require('./app');
const { initSocket } = require('./socket');

async function start() {
  try {
    await connectDB();
    await connectRedis();

    // Socket.io needs the raw HTTP server, so we create it ourselves instead of app.listen().
    const server = http.createServer(app);
    initSocket(server);

    server.listen(port, () => {
      console.log(`CreatorHub API running at http://localhost:${port}`);
      console.log(`Socket test page:          http://localhost:${port}/socket-test`);
    });

    // Close connections cleanly on Ctrl+C.
    const shutdown = async () => {
      console.log('Shutting down...');
      server.close();
      await redis.quit().catch(() => {});
      await require('mongoose').disconnect();
      process.exit(0);
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  } catch (err) {
    console.error('Failed to start:', err.message);
    console.error('Check that MongoDB and Redis are running and that MONGO_URI / REDIS_URL in .env are correct.');
    process.exit(1);
  }
}

start();
