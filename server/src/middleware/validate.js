'use strict';
const { validationResult } = require('express-validator');

/**
 * validateRequest — collects express-validator errors and returns 400.
 *
 * Why: keeps validation error formatting consistent with the API convention:
 *   { success: false, message: string, errors: Array<{ field, message }> }
 */
function validateRequest(req, res, next) {
  const result = validationResult(req);
  if (result.isEmpty()) return next();

  const errors = result.array().map((err) => ({
    field: err.path || err.param,
    message: err.msg,
  }));

  return res.status(400).json({
    success: false,
    message: errors[0]?.message || 'Validation failed',
    errors,
  });
}

module.exports = { validateRequest };
