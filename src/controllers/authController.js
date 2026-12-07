// Sign up, log in, and "who am I".
const User = require('../models/User');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { signToken } = require('../utils/token');
const { getOrCreateWallet } = require('../services/walletService');
const { sendMail } = require('../config/mailer');

exports.register = asyncHandler(async (req, res) => {
  const { name, username, email, password, role } = req.body;

  // Duplicate email/username is also caught by the unique index (409 from the error handler);
  // checking first just gives a clearer message.
  const taken = await User.findOne({ $or: [{ email }, { username }] }).select('email username');
  if (taken) {
    throw new AppError(taken.email === email ? 'Email is already registered' : 'Username is taken', 409);
  }

  const user = await User.create({ name, username, email, password, role });
  await getOrCreateWallet(user._id); // every user starts with an empty wallet

  // Not awaited: the user should not wait for the email server.
  sendMail({
    to: user.email,
    subject: 'Welcome to CreatorHub',
    text: `Hi ${user.name}, welcome to CreatorHub! Your ${user.role} account is ready.`,
  });

  res.status(201).json({ success: true, data: { token: signToken(user), user } });
});

exports.login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email }).select('+password');

  // Same message for "no such email" and "wrong password", so attackers cannot find out
  // which emails are registered.
  if (!user || !(await user.comparePassword(password))) {
    throw new AppError('Incorrect email or password', 401);
  }

  res.json({ success: true, data: { token: signToken(user), user } });
});

exports.me = asyncHandler(async (req, res) => {
  const wallet = await getOrCreateWallet(req.user._id);
  res.json({ success: true, data: { user: req.user, wallet } });
});
