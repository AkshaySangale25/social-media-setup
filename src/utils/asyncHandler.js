// Wraps an async route handler so any thrown error goes to the error middleware.
// Without this, every controller would need its own try/catch.
module.exports = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
