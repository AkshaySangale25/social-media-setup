const router = require('express').Router();
const { body } = require('express-validator');
const { rateLimit } = require('express-rate-limit');
const validate = require('../middleware/validate');
const { protect } = require('../middleware/auth');
const auth = require('../controllers/authController');

// Max 20 login/signup attempts per 15 minutes per IP: slows down password guessing.
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false });

router.post(
  '/register',
  authLimiter,
  [
    body('name').trim().notEmpty().withMessage('Name is required').isLength({ max: 60 }),
    body('username').trim().toLowerCase().matches(/^[a-z0-9_.]{3,30}$/)
      .withMessage('Username: 3-30 characters, letters, numbers, _ and . only'),
    body('email').trim().toLowerCase().isEmail().withMessage('A valid email is required'),
    body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters'),
    body('role').optional().isIn(['fan', 'creator']).withMessage('Role must be fan or creator'),
  ],
  validate,
  auth.register
);

router.post(
  '/login',
  authLimiter,
  [body('email').trim().toLowerCase().isEmail(), body('password').notEmpty()],
  validate,
  auth.login
);

router.get('/me', protect, auth.me);

module.exports = router;
