'use strict';
const jwt = require('jsonwebtoken');
const { JWT_SECRET, NODE_ENV } = require('../config/env');

const COOKIE_NAME = 'token';
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

function signAuthToken(user) {
  return jwt.sign({ sub: user._id.toString(), role: user.role }, JWT_SECRET, {
    expiresIn: '7d',
  });
}

/**
 * setAuthCookie — writes the JWT in an httpOnly cookie.
 *
 * Why: in production Vercel deploys client and server on separate domains,
 * which requires sameSite:'none' and secure:true (HTTPS). Locally on localhost
 * HTTP, sameSite:'lax' lets cookies travel through the Vite dev proxy.
 */
function setAuthCookie(res, token) {
  const isProd = NODE_ENV === 'production';
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    maxAge: SEVEN_DAYS_MS,
    path: '/',
  });
}

function clearAuthCookie(res) {
  const isProd = NODE_ENV === 'production';
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    path: '/',
  });
}

module.exports = { signAuthToken, setAuthCookie, clearAuthCookie };
