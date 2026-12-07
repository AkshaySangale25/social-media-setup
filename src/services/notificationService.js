// Creates a notification, saves it, and pushes it live to the user if they are connected.
const Notification = require('../models/Notification');
const { emitToUser } = require('../socket');

async function notify({ user, actor = null, type, post = null, message }) {
  // Never notify people about their own actions (e.g. liking your own post).
  if (actor && actor.toString() === user.toString()) return null;

  try {
    const notification = await Notification.create({ user, actor, type, post, message });
    emitToUser(user, 'notification:new', notification.toJSON());
    return notification;
  } catch (err) {
    // A failed notification must not fail the like / comment / payment that triggered it.
    console.error('Notification failed:', err.message);
    return null;
  }
}

module.exports = { notify };
