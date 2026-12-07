const router = require('express').Router();
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const { protect, optionalAuth, restrictTo } = require('../middleware/auth');
const { upload } = require('../middleware/upload');
const users = require('../controllers/userController');

// "/me" routes come before "/:username" so Express does not treat "me" as a username.
router.patch(
  '/me',
  protect,
  upload.single('avatar'),
  [body('name').optional().trim().notEmpty().isLength({ max: 60 }), body('bio').optional().isLength({ max: 300 })],
  validate,
  users.updateMe
);
router.patch(
  '/me/subscription-price',
  protect,
  restrictTo('creator'),
  [body('price').isFloat({ gt: 0 }).withMessage('Price (in rupees) is required')],
  validate,
  users.setSubscriptionPrice
);

router.get('/', optionalAuth, users.searchUsers);
router.post('/:id/follow', protect, users.follow);
router.delete('/:id/follow', protect, users.unfollow);
router.get('/:id/posts', optionalAuth, users.getUserPosts);
router.get('/:username', optionalAuth, users.getProfile);

module.exports = router;
