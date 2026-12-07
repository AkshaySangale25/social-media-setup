// Create, read and delete posts; like, unlike and comment.
const fs = require('fs/promises');
const path = require('path');
const Post = require('../models/Post');
const Like = require('../models/Like');
const Comment = require('../models/Comment');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const paginate = require('../utils/paginate');
const { UPLOAD_DIR } = require('../middleware/upload');
const { presentPosts, canViewPost, activeSubscriptionSet } = require('../services/accessService');
const { getLikeCount, changeLikeCount, attachLikeCounts, clearFeed } = require('../services/cacheService');
const { notify } = require('../services/notificationService');

// Loads a post and checks the viewer may see it (used by like and comment).
async function loadViewablePost(postId, viewer) {
  const post = await Post.findById(postId);
  if (!post) throw new AppError('Post not found', 404);
  const subscribed = await activeSubscriptionSet(viewer._id, [post.creator]);
  if (!canViewPost(post, viewer, subscribed)) throw new AppError('Subscribe to this creator to interact with this post', 403);
  return post;
}

// POST /api/posts  (creators only, multipart form: image, caption, visibility)
exports.createPost = asyncHandler(async (req, res) => {
  if (!req.file) throw new AppError('Please attach an image in the "image" field', 400);
  const post = await Post.create({
    creator: req.user._id,
    caption: req.body.caption || '',
    visibility: req.body.visibility === 'subscribers' ? 'subscribers' : 'free',
    mediaUrl: `/uploads/${req.file.filename}`,
  });
  await clearFeed(req.user._id); // the creator sees their new post in their own feed at once
  res.status(201).json({ success: true, data: post });
});

// GET /api/posts/:id  (public)
exports.getPost = asyncHandler(async (req, res) => {
  const post = await Post.findById(req.params.id).populate('creator', 'name username avatarUrl subscriptionPrice');
  if (!post) throw new AppError('Post not found', 404);
  const [data] = await presentPosts([post], req.user);
  data.likesCount = await getLikeCount(post._id);
  res.json({ success: true, data });
});

// DELETE /api/posts/:id  (only the creator who made it)
exports.deletePost = asyncHandler(async (req, res) => {
  const post = await Post.findById(req.params.id);
  if (!post) throw new AppError('Post not found', 404);
  if (!post.creator.equals(req.user._id)) throw new AppError('You can only delete your own posts', 403);

  await Promise.all([post.deleteOne(), Like.deleteMany({ post: post._id }), Comment.deleteMany({ post: post._id })]);
  // Remove the image file too; ignore the error if it is already gone.
  await clearFeed(req.user._id);
  await fs.unlink(path.join(UPLOAD_DIR, path.basename(post.mediaUrl))).catch(() => {});
  res.json({ success: true, message: 'Post deleted' });
});

// POST /api/posts/:id/like
exports.likePost = asyncHandler(async (req, res) => {
  const post = await loadViewablePost(req.params.id, req.user);
  try {
    await Like.create({ post: post._id, user: req.user._id });
  } catch (err) {
    if (err.code === 11000) {
      return res.json({ success: true, message: 'Already liked', data: { likesCount: await getLikeCount(post._id) } });
    }
    throw err;
  }
  await Post.updateOne({ _id: post._id }, { $inc: { likesCount: 1 } });
  await changeLikeCount(post._id, 1);
  await clearFeed(req.user._id); // the cached feed stores "likedByMe", so refresh it
  await notify({ user: post.creator, actor: req.user._id, type: 'like', post: post._id, message: `${req.user.name} liked your post` });
  res.status(201).json({ success: true, data: { likesCount: await getLikeCount(post._id) } });
});

// DELETE /api/posts/:id/like
exports.unlikePost = asyncHandler(async (req, res) => {
  const removed = await Like.findOneAndDelete({ post: req.params.id, user: req.user._id });
  if (removed) {
    await Post.updateOne({ _id: req.params.id, likesCount: { $gt: 0 } }, { $inc: { likesCount: -1 } });
    await changeLikeCount(req.params.id, -1);
    await clearFeed(req.user._id);
  }
  res.json({ success: true, data: { likesCount: await getLikeCount(req.params.id) } });
});

// POST /api/posts/:id/comments  body: { text }
exports.addComment = asyncHandler(async (req, res) => {
  const post = await loadViewablePost(req.params.id, req.user);
  const comment = await Comment.create({ post: post._id, user: req.user._id, text: req.body.text });
  await Post.updateOne({ _id: post._id }, { $inc: { commentsCount: 1 } });
  await notify({
    user: post.creator, actor: req.user._id, type: 'comment', post: post._id,
    message: `${req.user.name} commented: "${comment.text.slice(0, 60)}"`,
  });
  await comment.populate('user', 'name username avatarUrl');
  res.status(201).json({ success: true, data: comment });
});

// GET /api/posts/:id/comments?page=1
exports.getComments = asyncHandler(async (req, res) => {
  const post = await Post.findById(req.params.id);
  if (!post) throw new AppError('Post not found', 404);
  const subscribed = await activeSubscriptionSet(req.user?._id, [post.creator]);
  if (!canViewPost(post, req.user, subscribed)) throw new AppError('Subscribe to see comments on this post', 403);

  const { page, limit, skip } = paginate(req.query, 20);
  const comments = await Comment.find({ post: post._id })
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit)
    .populate('user', 'name username avatarUrl');
  res.json({ success: true, page, limit, data: comments });
});

// Exported for the feed controller.
exports.presentWithCounts = async (posts, viewer) => attachLikeCounts(await presentPosts(posts, viewer));
