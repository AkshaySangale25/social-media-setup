// Runs express-validator rules and returns a 422 with every problem at once.
// Usage in a route: router.post('/x', [body('email').isEmail()], validate, controller)
const { validationResult } = require('express-validator');

module.exports = (req, res, next) => {
  const errors = validationResult(req);
  if (errors.isEmpty()) return next();
  return res.status(422).json({
    success: false,
    message: 'Validation failed',
    errors: errors.array().map((e) => ({ field: e.path, message: e.msg })),
  });
};
