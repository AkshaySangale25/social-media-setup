// Every user has exactly one wallet. Fans spend from it; creators receive subscription earnings into it.
const mongoose = require('mongoose');

const walletSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    // Balance in paise. "min: 0" is a safety net; the real protection is the atomic
    // conditional update in walletService (balance >= amount checked inside the same query).
    balance: { type: Number, default: 0, min: 0 },
    currency: { type: String, default: 'INR' },
  },
  { timestamps: true }
);

walletSchema.set('toJSON', {
  transform: (doc, ret) => {
    delete ret.__v;
    ret.balanceRupees = ret.balance / 100;
    return ret;
  },
});

module.exports = mongoose.model('Wallet', walletSchema);
