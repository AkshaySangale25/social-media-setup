// Saved notifications, so a user who was offline still sees them later.
// Online users also receive them instantly through Socket.io.
const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }, // who receives it
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }, // who caused it
    type: {
      type: String,
      enum: ['new_subscriber', 'new_follower', 'like', 'comment', 'message', 'withdrawal'],
      required: true,
    },
    post: { type: mongoose.Schema.Types.ObjectId, ref: 'Post', default: null },
    message: { type: String, required: true },
    read: { type: Boolean, default: false },
  },
  { timestamps: true }
);

notificationSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model('Notification', notificationSchema);
