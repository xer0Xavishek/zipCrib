'use strict';
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const {
  CLIENT_URL,
  GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET,
  GOOGLE_REDIRECT_URI,
  NODE_ENV,
} = require('../config/env');
const { signAuthToken, setAuthCookie, clearAuthCookie } = require('../utils/jwt');
const { uploadImage, deleteImage } = require('../services/cloudinary');

const OAUTH_STATE_COOKIE = 'zipcrib_oauth_state';

/**
 * POST /api/auth/signup — create an owner or brand account.
 */
async function signup(req, res) {
  const { name, email, password, phone, role } = req.body;

  const existing = await User.findOne({ email: email.toLowerCase() });
  if (existing) {
    return res.status(409).json({
      success: false,
      message: 'An account with this email already exists',
    });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await User.create({
    name: name.trim(),
    email: email.toLowerCase().trim(),
    passwordHash,
    phone: (phone || '').trim(),
    role, // validated in route to be only 'owner' or 'brand'
  });

  const token = signAuthToken(user);
  setAuthCookie(res, token);

  return res.status(201).json({
    success: true,
    data: { user: user.toSafeObject() },
    message: 'Account created successfully',
  });
}

/**
 * POST /api/auth/login — verify credentials and issue httpOnly JWT cookie.
 */
async function login(req, res) {
  const { email, password } = req.body;

  const user = await User.findOne({ email: email.toLowerCase().trim() }).select(
    '+passwordHash +googleCalendarTokens'
  );
  if (!user || !user.passwordHash) {
    return res.status(401).json({
      success: false,
      message: 'Invalid email or password',
    });
  }

  if (user.isSuspended) {
    return res.status(403).json({
      success: false,
      message: 'Your account has been suspended. Please contact support.',
    });
  }

  const matches = await bcrypt.compare(password, user.passwordHash);
  if (!matches) {
    return res.status(401).json({
      success: false,
      message: 'Invalid email or password',
    });
  }

  const token = signAuthToken(user);
  setAuthCookie(res, token);

  return res.json({
    success: true,
    data: { user: user.toSafeObject() },
  });
}

/**
 * POST /api/auth/logout — clear the session cookie.
 */
function logout(req, res) {
  clearAuthCookie(res);
  return res.json({ success: true, message: 'Logged out' });
}

/**
 * GET /api/auth/me — return the currently authenticated user.
 */
function getMe(req, res) {
  return res.json({
    success: true,
    data: { user: req.user.toSafeObject() },
  });
}

/**
 * PUT /api/auth/me — update name, phone, and optional avatar via Cloudinary.
 */
async function updateProfile(req, res) {
  const { name, phone, avatarDataUrl } = req.body;
  const user = req.user;

  if (typeof name === 'string' && name.trim()) {
    user.name = name.trim();
  }
  if (typeof phone === 'string') {
    user.phone = phone.trim();
  }

  if (avatarDataUrl) {
    // Reject non-image payloads early before calling Cloudinary
    if (!avatarDataUrl.startsWith('data:image/')) {
      return res.status(400).json({
        success: false,
        message: 'Avatar must be a valid image file',
      });
    }

    const uploaded = await uploadImage(avatarDataUrl, {
      folder: 'zipcrib/avatars',
      transformation: [{ width: 320, height: 320, crop: 'fill', gravity: 'face' }],
    });

    const previousPublicId = user.avatarPublicId;
    user.avatarUrl = uploaded.url;
    user.avatarPublicId = uploaded.publicId;

    // Best-effort cleanup of the old Cloudinary asset
    if (previousPublicId && previousPublicId !== uploaded.publicId) {
      deleteImage(previousPublicId).catch(() => {});
    }
  }

  await user.save();

  return res.json({
    success: true,
    data: { user: user.toSafeObject() },
    message: 'Profile updated',
  });
}

/**
 * PUT /api/auth/password — change password (or set one for Google-only accounts).
 */
async function changePassword(req, res) {
  const { currentPassword, newPassword } = req.body;
  const user = req.user;

  if (user.passwordHash) {
    if (!currentPassword) {
      return res.status(400).json({
        success: false,
        message: 'Current password is required',
      });
    }
    const matches = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!matches) {
      return res.status(400).json({
        success: false,
        message: 'Current password is incorrect',
      });
    }
  }

  user.passwordHash = await bcrypt.hash(newPassword, 10);
  await user.save();

  return res.json({
    success: true,
    data: { user: user.toSafeObject() },
    message: 'Password updated successfully',
  });
}

/**
 * GET /api/auth/google — redirect browser to Google's OAuth 2.0 consent screen.
 */
function googleStart(req, res) {
  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET || !GOOGLE_REDIRECT_URI) {
    return res.redirect(`${CLIENT_URL}/login?error=oauth_not_configured`);
  }

  const requestedRole = req.query.role === 'owner' ? 'owner' : 'brand';
  const nonce = crypto.randomBytes(16).toString('hex');
  const state = `${nonce}.${requestedRole}`;

  const isProd = NODE_ENV === 'production';
  res.cookie(OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    maxAge: 10 * 60 * 1000,
    path: '/',
  });

  const params = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    redirect_uri: GOOGLE_REDIRECT_URI,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account',
  });

  return res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
}

/**
 * GET /api/auth/google/callback — exchange code, find/link/create user, set JWT.
 */
async function googleCallback(req, res) {
  const { code, state, error } = req.query;
  const expectedState = req.cookies?.[OAUTH_STATE_COOKIE];

  res.clearCookie(OAUTH_STATE_COOKIE, { path: '/' });

  if (error || !code || !state || state !== expectedState) {
    return res.redirect(`${CLIENT_URL}/login?error=google_auth_failed`);
  }

  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET || !GOOGLE_REDIRECT_URI) {
    return res.redirect(`${CLIENT_URL}/login?error=oauth_not_configured`);
  }

  try {
    // 1. Exchange authorization code for an access token
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: String(code),
        client_id: GOOGLE_CLIENT_ID,
        client_secret: GOOGLE_CLIENT_SECRET,
        redirect_uri: GOOGLE_REDIRECT_URI,
        grant_type: 'authorization_code',
      }),
    });

    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.access_token) {
      return res.redirect(`${CLIENT_URL}/login?error=google_token_failed`);
    }

    // 2. Fetch the verified Google profile
    const profileRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const profile = await profileRes.json();

    if (!profileRes.ok || !profile.email || profile.email_verified === false) {
      return res.redirect(`${CLIENT_URL}/login?error=google_email_unverified`);
    }

    const email = profile.email.toLowerCase().trim();
    const googleId = profile.sub;
    const [, rolePart] = String(state).split('.');
    const signupRole = rolePart === 'owner' ? 'owner' : 'brand';

    // 3. Find existing user by googleId or email, otherwise create one
    let user = await User.findOne({ $or: [{ googleId }, { email }] }).select(
      '+passwordHash +googleCalendarTokens'
    );

    if (user) {
      let dirty = false;
      if (!user.googleId) {
        user.googleId = googleId;
        dirty = true;
      }
      if (!user.avatarUrl && profile.picture) {
        user.avatarUrl = profile.picture;
        dirty = true;
      }
      if (dirty) await user.save();
    } else {
      user = await User.create({
        name: profile.name || email.split('@')[0],
        email,
        googleId,
        avatarUrl: profile.picture || '',
        role: signupRole,
      });
    }

    if (user.isSuspended) {
      return res.redirect(`${CLIENT_URL}/login?error=account_suspended`);
    }

    const token = signAuthToken(user);
    setAuthCookie(res, token);

    const target = user.role === 'admin' ? '/admin/users' : '/profile';
    return res.redirect(`${CLIENT_URL}${target}`);
  } catch (err) {
    console.error('Google OAuth callback error:', err.message);
    return res.redirect(`${CLIENT_URL}/login?error=google_auth_failed`);
  }
}

module.exports = {
  signup,
  login,
  logout,
  getMe,
  updateProfile,
  changePassword,
  googleStart,
  googleCallback,
};
