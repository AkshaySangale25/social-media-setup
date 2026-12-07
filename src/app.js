// Builds the Express app: security middleware, routes, and error handling.
// Kept separate from server.js so the app can be tested without starting a real server.
const fs = require('fs');
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');
const { clientUrl, nodeEnv } = require('./config/env');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const { UPLOAD_DIR } = require('./middleware/upload');

const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const postRoutes = require('./routes/postRoutes');
const {
  feedRouter, walletRouter, subscriptionRouter, chatRouter, notificationRouter,
} = require('./routes/otherRoutes');

const app = express();

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } })); // safe HTTP headers; images loadable by the frontend
app.use(cors({ origin: clientUrl === '*' ? true : clientUrl }));
app.use(express.json({ limit: '100kb' })); // JSON bodies only need to be small; images go through Multer
if (nodeEnv !== 'test') app.use(morgan('dev')); // logs each request: "POST /api/auth/login 200 45 ms"

// Uploaded images are served as static files: GET /uploads/<filename>
app.use('/uploads', express.static(UPLOAD_DIR));

app.get('/api/health', (req, res) => res.json({ success: true, status: 'ok', time: new Date() }));

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/posts', postRoutes);
app.use('/api/feed', feedRouter);
app.use('/api/wallet', walletRouter);
app.use('/api/subscriptions', subscriptionRouter);
app.use('/api/chat', chatRouter);
app.use('/api/notifications', notificationRouter);

// A small browser page to try Socket.io chat and live notifications (files in /public)
app.use('/socket-test', express.static(path.join(__dirname, '..', 'public')));

// If the React app has been built (client/dist), serve it too, so one server runs everything.
// Any non-API page (e.g. /wallet) returns index.html and React Router shows the right screen.
const CLIENT_DIST = path.join(__dirname, '..', 'client', 'dist');
if (fs.existsSync(CLIENT_DIST)) {
  app.use(express.static(CLIENT_DIST));
  app.get(/^\/(?!api|uploads|socket\.io|socket-test).*/, (req, res) => res.sendFile(path.join(CLIENT_DIST, 'index.html')));
}

app.use(notFound);
app.use(errorHandler);

module.exports = app;
