// A custom error with an HTTP status code.
// Throw it anywhere: `throw new AppError('Post not found', 404)`
// and the global error handler turns it into a clean JSON response.
class AppError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true; // an expected error, not a bug
  }
}

module.exports = AppError;
