// A user is either a "fan" (follows and subscribes) or a "creator" (posts content and earns money).
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    username: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[a-z0-9_.]{3,30}$/, 'Username can only use letters, numbers, _ and . (3-30 characters)'],
    },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    // select: false -> the password hash is never returned by queries unless we ask for it.
    password: { type: String, required: true, minlength: 8, select: false },
    role: { type: String, enum: ['fan', 'creator'], default: 'fan' },
    bio: { type: String, maxlength: 300, default: '' },
    avatarUrl: { type: String, default: null },

    // Creators only: monthly price in paise. 0 means "subscriptions not open yet".
    subscriptionPrice: { type: Number, default: 0, min: 0 },

    // Stored counters so a profile page does not need to count thousands of rows each time.
    followersCount: { type: Number, default: 0, min: 0 },
    followingCount: { type: Number, default: 0, min: 0 },
    subscribersCount: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

// Hash the password before saving. 12 salt rounds is a good balance of security and speed.
userSchema.pre('save', async function hashPassword(next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

userSchema.methods.comparePassword = function comparePassword(plain) {
  return bcrypt.compare(plain, this.password);
};

// Remove private fields whenever a user is sent as JSON.
userSchema.set('toJSON', {
  transform: (doc, ret) => {
    delete ret.password;
    delete ret.__v;
    ret.subscriptionPriceRupees = ret.subscriptionPrice / 100;
    return ret;
  },
});

module.exports = mongoose.model('User', userSchema);
