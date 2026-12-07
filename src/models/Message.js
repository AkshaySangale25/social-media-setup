// A chat message between two users.
// conversationId is the two user ids sorted and joined ("idA_idB"), so both people
// always get the same id and one index serves the whole conversation.
const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema(
  {
    conversationId: { type: String, required: true },
    from: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    to: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    text: { type: String, required: true, trim: true, maxlength: 2000 },
    readAt: { type: Date, default: null },
  },
  { timestamps: true }
);

messageSchema.index({ conversationId: 1, createdAt: -1 });
messageSchema.index({ to: 1, readAt: 1 }); // unread count

messageSchema.statics.conversationIdFor = (a, b) => [a.toString(), b.toString()].sort().join('_');

module.exports = mongoose.model('Message', messageSchema);
