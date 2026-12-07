// One place that turns every error into a clean JSON response.
// Known errors get a friendly message; unknown errors (bugs) are logged and hidden from the client.
const multer = require('multer');
const { nodeEnv } = require('../config/env');

function notFound(req, res) {
  res.status(404).json({ success: false, message: `Route not found: ${req.method} ${req.originalUrl}` });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  let status = err.statusCode || 500;
  let message = err.message || 'Something went wrong';

  if (err.name === 'CastError') {
    status = 400;
    message = `Invalid ${err.path}: ${err.value}`; // e.g. a malformed MongoDB id in the URL
  } else if (err.code === 11000) {
    status = 409;
    message = `${Object.keys(err.keyValue || {}).join(', ') || 'Value'} already exists`; // unique index hit
  } else if (err.name === 'ValidationError') {
    status = 422;
    message = Object.values(err.errors).map((e) => e.message).join(', ');
  } else if (err.name === 'JsonWebTokenError') {
    status = 401;
    message = 'Invalid token, please log in again';
  } else if (err.name === 'TokenExpiredError') {
    status = 401;
    message = 'Your session has expired, please log in again';
  } else if (err instanceof multer.MulterError) {
    status = 400;
    message = err.code === 'LIMIT_FILE_SIZE' ? 'Image must be 5 MB or smaller' : err.message;
  }

  if (status >= 500) {
    console.error(err);
    if (nodeEnv === 'production') message = 'Something went wrong';
  }

  res.status(status).json({ success: false, message });
}

module.exports = { notFound, errorHandler };
