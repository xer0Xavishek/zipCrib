'use strict';
/**
 * requestLogger middleware.
 *
 * Why: a simple one-liner that prints method, path, status and duration.
 * We write our own instead of adding morgan to keep dependencies minimal and
 * so students can read and explain every line.
 */
function requestLogger(req, res, next) {
  const start = Date.now();

  // Listen for the response to finish so we can log the status code.
  res.on('finish', () => {
    const ms = Date.now() - start;
    console.log(`${req.method} ${req.originalUrl} ${res.statusCode} ${ms}ms`);
  });

  next();
}

module.exports = { requestLogger };
