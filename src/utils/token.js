// JWT helpers used by login, the auth middleware and the Socket.io handshake.
const jwt = require('jsonwebtoken');
const { jwtSecret, jwtExpiresIn } = require('../config/env');

// The token only carries the user id and role. Never put passwords or private data in a JWT:
// anyone can decode it (it is signed, not encrypted).
const signToken = (user) =>
  jwt.sign({ id: user._id.toString(), role: user.role }, jwtSecret, { expiresIn: jwtExpiresIn });

const verifyToken = (token) => jwt.verify(token, jwtSecret);

module.exports = { signToken, verifyToken };
