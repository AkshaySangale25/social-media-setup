const router = require('express').Router();
const { body, param } = require('express-validator');
const validate = require('../middleware/validate');
const { protect, optionalAuth, restrictTo } = require('../middleware/auth');
const { upload } = require('../middleware/upload');
const posts = require('../controllers/postController');

const validId = param('id').isMongoId().withMessage('Invalid post id');

router.post(
  '/',
  protect,
  restrictTo('creator'),
  upload.single('image'), // Multer reads the multipart form and saves the file before validation runs
  [
    body('caption').optional().isLength({ max: 2200 }),
    body('visibility').optional().isIn(['free', 'subscribers']).withMessage('visibility must be free or subscribers'),
  ],
  validate,
  posts.createPost
);

router.get('/:id', [validId], validate, optionalAuth, posts.getPost);
router.delete('/:id', protect, [validId], validate, posts.deletePost);

router.post('/:id/like', protect, [validId], validate, posts.likePost);
router.delete('/:id/like', protect, [validId], validate, posts.unlikePost);

router.get('/:id/comments', [validId], validate, optionalAuth, posts.getComments);
router.post(
  '/:id/comments',
  protect,
  [validId, body('text').trim().notEmpty().withMessage('Comment text is required').isLength({ max: 1000 })],
  validate,
  posts.addComment
);

module.exports = router;
