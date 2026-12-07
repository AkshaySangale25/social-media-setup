// All money logic lives here, so controllers never change balances directly.
//
// Two rules keep money safe:
// 1. ATOMIC DEBIT: we take money with ONE query that checks and subtracts together:
//      findOneAndUpdate({ user, balance: { $gte: amount } }, { $inc: { balance: -amount } })
//    If two withdrawals arrive at the same moment, MongoDB applies them one after another,
//    and the second one simply does not match if the money is gone. The balance can never go below 0.
//    (Reading the balance first and saving later would let both requests pass the check.)
// 2. IDEMPOTENCY: deposits and withdrawals accept an "Idempotency-Key". Sending the same key
//    twice returns the first result instead of moving money again.
const Wallet = require('../models/Wallet');
const Transaction = require('../models/Transaction');
const AppError = require('../utils/AppError');

async function getOrCreateWallet(userId) {
  return Wallet.findOneAndUpdate(
    { user: userId },
    { $setOnInsert: { balance: 0 } },
    { new: true, upsert: true }
  );
}

// Returns the earlier transaction if this idempotency key was already used.
async function findByIdempotencyKey(userId, key) {
  if (!key) return null;
  return Transaction.findOne({ user: userId, idempotencyKey: key });
}

async function credit(userId, amount) {
  await getOrCreateWallet(userId); // make sure the wallet exists, then add with a plain atomic $inc
  return Wallet.findOneAndUpdate({ user: userId }, { $inc: { balance: amount } }, { new: true });
}

// Returns the updated wallet, or null if there was not enough money.
async function debit(userId, amount) {
  return Wallet.findOneAndUpdate(
    { user: userId, balance: { $gte: amount } },
    { $inc: { balance: -amount } },
    { new: true }
  );
}

// Record the transaction first (status "pending"), so the idempotency key is claimed before
// any money moves. If a second request with the same key races us, the unique index rejects it.
async function claimTransaction(data) {
  try {
    return { tx: await Transaction.create({ ...data, status: 'pending' }), duplicate: false };
  } catch (err) {
    if (err.code === 11000 && data.idempotencyKey) {
      return { tx: await findByIdempotencyKey(data.user, data.idempotencyKey), duplicate: true };
    }
    throw err;
  }
}

/**
 * Add money to a wallet.
 * In production this runs only after the payment gateway (e.g. Razorpay) confirms the payment
 * through a verified webhook. Here it is a test top-up so the project runs without real money.
 */
async function deposit(userId, amount, idempotencyKey) {
  const { tx, duplicate } = await claimTransaction({
    user: userId,
    type: 'deposit',
    direction: 'credit',
    amount,
    idempotencyKey,
    note: 'Test top-up',
  });
  if (duplicate) return { transaction: tx, duplicate: true };

  try {
    const wallet = await credit(userId, amount);
    tx.status = 'completed';
    tx.balanceAfter = wallet.balance;
    await tx.save();
    return { transaction: tx, wallet, duplicate: false };
  } catch (err) {
    tx.status = 'failed';
    await tx.save();
    throw err;
  }
}

/**
 * Creator asks to withdraw earnings. The money leaves the wallet now and the request stays
 * "pending" until a payout job or admin sends it to the creator's bank.
 */
async function withdraw(userId, amount, idempotencyKey) {
  const { tx, duplicate } = await claimTransaction({
    user: userId,
    type: 'withdrawal',
    direction: 'debit',
    amount,
    idempotencyKey,
    note: 'Withdrawal request',
  });
  if (duplicate) return { transaction: tx, duplicate: true };

  const wallet = await debit(userId, amount);
  if (!wallet) {
    tx.status = 'failed';
    tx.note = 'Insufficient balance';
    await tx.save();
    throw new AppError('Insufficient balance', 400);
  }

  tx.balanceAfter = wallet.balance; // status stays "pending" until the payout is sent
  await tx.save();
  return { transaction: tx, wallet, duplicate: false };
}

/**
 * Moves a subscription payment from fan to creator, keeping the platform fee.
 * Steps: debit fan -> credit creator -> write both ledger rows.
 * If crediting the creator fails after the fan was charged, we refund the fan (a "compensating action").
 * With a MongoDB replica set you could wrap both steps in a multi-document transaction instead.
 */
async function paySubscription({ fanId, creatorId, price, feePercent, subscriptionId }) {
  const fee = Math.floor((price * feePercent) / 100);
  const creatorShare = price - fee;

  const fanWallet = await debit(fanId, price);
  if (!fanWallet) throw new AppError('Insufficient wallet balance. Please add money first.', 400);

  let creatorWallet;
  try {
    creatorWallet = await credit(creatorId, creatorShare);
  } catch (err) {
    await credit(fanId, price); // refund
    await Transaction.create({
      user: fanId, type: 'refund', direction: 'credit', amount: price, counterparty: creatorId,
      note: 'Automatic refund: subscription payment could not be completed',
    });
    throw err;
  }

  await Transaction.insertMany([
    {
      user: fanId, type: 'subscription_payment', direction: 'debit', amount: price,
      balanceAfter: fanWallet.balance, counterparty: creatorId, subscription: subscriptionId,
    },
    {
      user: creatorId, type: 'subscription_earning', direction: 'credit', amount: creatorShare,
      balanceAfter: creatorWallet.balance, counterparty: fanId, subscription: subscriptionId,
      note: `Platform fee: ${fee / 100} INR`,
    },
  ]);

  return { fanWallet, creatorWallet, fee, creatorShare };
}

module.exports = { getOrCreateWallet, deposit, withdraw, paySubscription };
