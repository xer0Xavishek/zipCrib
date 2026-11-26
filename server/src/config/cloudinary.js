'use strict';
const { v2: cloudinary } = require('cloudinary');
const {
  CLOUDINARY_CLOUD_NAME,
  CLOUDINARY_API_KEY,
  CLOUDINARY_API_SECRET,
} = require('./env');

/**
 * Configures the Cloudinary v2 client from server environment variables.
 *
 * Why: keeps credentials strictly on the backend and fails clearly at upload
 * time if a developer hasn't added Cloudinary keys to server/.env yet.
 */
if (CLOUDINARY_CLOUD_NAME && CLOUDINARY_API_KEY && CLOUDINARY_API_SECRET) {
  cloudinary.config({
    cloud_name: CLOUDINARY_CLOUD_NAME,
    api_key: CLOUDINARY_API_KEY,
    api_secret: CLOUDINARY_API_SECRET,
    secure: true,
  });
}

module.exports = cloudinary;
