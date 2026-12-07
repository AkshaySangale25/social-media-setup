// Wallet: balance, test top-up, withdrawal requests and transaction history.
const Transaction = require('../models/Transaction');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const paginate = require('../utils/paginate');
const { rupeesToPaise } = require('../utils/money');
const { minWithdrawalPaise } = require('../config/env');
const walletService = require('../services/walletService');
const { notify } = require('../services/notificationService');

const idempotencyKey = (req) => {
  const key = req.get('Idempotency-Key');
  if (key && key.length > 100) throw new AppError('Idempotency-Key is too long', 400);
  return key || undefined;
};

// GET /api/wallet
exports.getWallet = asyncHandler(async (req, res) => {
  const wallet = await walletService.getOrCreateWallet(req.user._id);
  res.json({ success: true, data: wallet });
});

// POST /api/wallet/deposit  body: { amount: 500 } (rupees)  header: Idempotency-Key (optional)
exports.deposit = asyncHandler(async (req, res) => {
  const amount = rupeesToPaise(req.body.amount);
  if (amount > 10000000) throw new AppError('Maximum top-up is ₹1,00,000', 400);

  const result = await walletService.deposit(req.user._id, amount, idempotencyKey(req));
  const wallet = result.wallet || (await walletService.getOrCreateWallet(req.user._id));
  res.status(result.duplicate ? 200 : 201).json({
    success: true,
    duplicate: result.duplicate, // true = this key was already used, no money was added again
    data: { transaction: result.transaction, wallet },
  });
});

// POST /api/wallet/withdraw  (creators only) body: { amount: 1000 }
exports.withdraw = asyncHandler(async (req, res) => {
  const amount = rupeesToPaise(req.body.amount);
  if (amount < minWithdrawalPaise) throw new AppError(`Minimum withdrawal is ₹${minWithdrawalPaise / 100}`, 400);

  const result = await walletService.withdraw(req.user._id, amount, idempotencyKey(req));
  if (!result.duplicate) {
    await notify({
      user: req.user._id, type: 'withdrawal',
      message: `Your withdrawal of ₹${amount / 100} is being processed`,
    });
  }
  const wallet = result.wallet || (await walletService.getOrCreateWallet(req.user._id));
  res.status(result.duplicate ? 200 : 201).json({
    success: true,
    duplicate: result.duplicate,
    data: { transaction: result.transaction, wallet },
  });
});

// GET /api/wallet/transactions?page=1&type=deposit
exports.getTransactions = asyncHandler(async (req, res) => {
  const { page, limit, skip } = paginate(req.query, 20);
  const filter = { user: req.user._id };
  if (req.query.type) filter.type = req.query.type;
  const transactions = await Transaction.find(filter)
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit)
    .populate('counterparty', 'name username');
  res.json({ success: true, page, limit, data: transactions });
});
