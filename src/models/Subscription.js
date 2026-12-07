// A fan's paid subscription to a creator. Active while expiresAt is in the future.
// Renewing extends the same row instead of creating a new one.
const mongoose = require('mongoose');

const subscriptionSchema = new mongoose.Schema(
  {
    fan: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    creator: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    lastPricePaid: { type: Number, required: true }, // paise
    totalPaid: { type: Number, default: 0 }, // paise, across all renewals
    startedAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);

subscriptionSchema.index({ fan: 1, creator: 1 }, { unique: true }); // one row per fan-creator pair
subscriptionSchema.index({ creator: 1, expiresAt: -1 }); // "list my active subscribers"

subscriptionSchema.virtual('isActive').get(function isActive() {
  return this.expiresAt > new Date();
});

subscriptionSchema.set('toJSON', {
  virtuals: true,
  transform: (doc, ret) => {
    delete ret.__v;
    delete ret.id;
    return ret;
  },
});

module.exports = mongoose.model('Subscription', subscriptionSchema);
