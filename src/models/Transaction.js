// A permanent record of every money movement (a ledger).
// The wallet balance says "how much now"; transactions say "why".
const mongoose = require('mongoose');

const transactionSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    type: {
      type: String,
      enum: ['deposit', 'withdrawal', 'subscription_payment', 'subscription_earning', 'refund'],
      required: true,
    },
    direction: { type: String, enum: ['credit', 'debit'], required: true },
    amount: { type: Number, required: true, min: 1 }, // paise
    status: { type: String, enum: ['pending', 'completed', 'failed'], default: 'completed' },
    balanceAfter: { type: Number, default: null },
    // Who was on the other side (creator for a payment, fan for an earning).
    counterparty: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    subscription: { type: mongoose.Schema.Types.ObjectId, ref: 'Subscription', default: null },
    // Sent by the client in the "Idempotency-Key" header. If the same request is sent twice
    // (double click, network retry), the second one finds this key and is not processed again.
    idempotencyKey: { type: String, default: undefined },
    note: { type: String, default: '' },
  },
  { timestamps: true }
);

transactionSchema.index({ user: 1, createdAt: -1 });
// Unique per user, but only when a key exists (partial index), so normal rows without a key are fine.
transactionSchema.index(
  { user: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } }
);

transactionSchema.set('toJSON', {
  transform: (doc, ret) => {
    delete ret.__v;
    ret.amountRupees = ret.amount / 100;
    if (ret.balanceAfter !== null && ret.balanceAfter !== undefined) ret.balanceAfterRupees = ret.balanceAfter / 100;
    return ret;
  },
});

module.exports = mongoose.model('Transaction', transactionSchema);
