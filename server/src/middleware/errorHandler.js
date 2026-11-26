'use strict';
/**
 * Central error handler.
 *
 * Why: Express identifies a 4-argument middleware as an error handler.
 * Every async route should use a try/catch that calls next(err), or be
 * wrapped with the asyncHandler utility (utils/asyncHandler.js).
 *
 * Response shape matches the project API convention:
 *   { success: false, message: string, errors?: object[] }
 */
function errorHandler(err, req, res, next) { // eslint-disable-line no-unused-vars
  // express-validator attaches an `errors` array to validation failures.
  const status  = err.status || err.statusCode || 500;
  const message = err.message || 'Internal server error';

  // Print the full stack in development so debugging is easy.
  if (process.env.NODE_ENV !== 'production') {
    console.error(err.stack || err);
  }

  res.status(status).json({
    success: false,
    message,
    // Only include the validation error array when it exists.
    ...(err.errors && { errors: err.errors }),
  });
}

module.exports = { errorHandler };
