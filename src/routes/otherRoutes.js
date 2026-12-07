// Smaller route groups: feed, wallet, subscriptions, chat, notifications.
const express = require('express');
const { body, param } = require('express-validator');
const validate = require('../middleware/validate');
const { protect, restrictTo } = require('../middleware/auth');

const feed = require('../controllers/feedController');
const wallet = require('../controllers/walletController');
const subs = require('../controllers/subscriptionController');
const chat = require('../controllers/chatController');
const notifications = require('../controllers/notificationController');

const amountRule = body('amount').isFloat({ gt: 0 }).withMessage('Amount (in rupees) is required');

// ---- Feed ----
const feedRouter = express.Router();
feedRouter.get('/', protect, feed.getFeed);

// ---- Wallet ----
const walletRouter = express.Router();
walletRouter.use(protect);
walletRouter.get('/', wallet.getWallet);
walletRouter.post('/deposit', [amountRule], validate, wallet.deposit);
walletRouter.post('/withdraw', restrictTo('creator'), [amountRule], validate, wallet.withdraw);
walletRouter.get('/transactions', wallet.getTransactions);

// ---- Subscriptions ----
const subscriptionRouter = express.Router();
subscriptionRouter.use(protect);
subscriptionRouter.get('/', subs.mySubscriptions);
subscriptionRouter.get('/subscribers', restrictTo('creator'), subs.mySubscribers);
subscriptionRouter.post('/:creatorId', subs.subscribe);

// ---- Chat ----
const chatRouter = express.Router();
chatRouter.use(protect);
chatRouter.get('/conversations', chat.getConversations);
chatRouter.get('/:userId/messages', [param('userId').isMongoId()], validate, chat.getMessages);
chatRouter.post(
  '/:userId/messages',
  [param('userId').isMongoId(), body('text').trim().notEmpty().isLength({ max: 2000 })],
  validate,
  chat.sendMessage
);
chatRouter.patch('/:userId/read', [param('userId').isMongoId()], validate, chat.markRead);

// ---- Notifications ----
const notificationRouter = express.Router();
notificationRouter.use(protect);
notificationRouter.get('/', notifications.list);
notificationRouter.patch('/read-all', notifications.markAll);
notificationRouter.patch('/:id/read', [param('id').isMongoId()], validate, notifications.markOne);

module.exports = { feedRouter, walletRouter, subscriptionRouter, chatRouter, notificationRouter };
