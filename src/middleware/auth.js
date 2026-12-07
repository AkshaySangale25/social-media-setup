// Authentication and authorization middleware.
//   protect      -> the request must have a valid JWT (user is logged in)
//   optionalAuth -> attach the user if a token is sent, but allow guests too
//   restrictTo   -> only some roles may continue (e.g. only creators can post)
const User = require('../models/User');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { verifyToken } = require('../utils/token');

function readToken(req) {
  const header = req.headers.authorization || '';
  return header.startsWith('Bearer ') ? header.slice(7) : null;
}

async function loadUser(token) {
  const payload = verifyToken(token); // throws if the token is fake or expired
  const user = await User.findById(payload.id);
  if (!user) throw new AppError('The user for this token no longer exists', 401);
  return user;
}

const protect = asyncHandler(async (req, res, next) => {
  const token = readToken(req);
  if (!token) throw new AppError('Please log in to continue', 401);
  req.user = await loadUser(token);
  next();
});

const optionalAuth = asyncHandler(async (req, res, next) => {
  const token = readToken(req);
  if (token) {
    try {
      req.user = await loadUser(token);
    } catch {
      req.user = null; // a bad token on a public route just means "guest"
    }
  }
  next();
});

const restrictTo = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) {
    return next(new AppError(`Only ${roles.join(' or ')} accounts can do this`, 403));
  }
  next();
};

module.exports = { protect, optionalAuth, restrictTo };
