// A photo post by a creator. "subscribers" posts are locked for anyone without an active subscription.
const mongoose = require('mongoose');

const postSchema = new mongoose.Schema(
  {
    creator: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    caption: { type: String, maxlength: 2200, default: '' },
    mediaUrl: { type: String, required: true },
    visibility: { type: String, enum: ['free', 'subscribers'], default: 'free' },
    likesCount: { type: Number, default: 0, min: 0 },
    commentsCount: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

// The feed and profile pages both ask "posts by these creators, newest first".
postSchema.index({ creator: 1, createdAt: -1 });

module.exports = mongoose.model('Post', postSchema);
