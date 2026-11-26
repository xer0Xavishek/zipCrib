'use strict';
const cloudinary = require('../config/cloudinary');
const {
  CLOUDINARY_CLOUD_NAME,
  CLOUDINARY_API_KEY,
  CLOUDINARY_API_SECRET,
} = require('../config/env');

function assertCloudinaryConfigured() {
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) {
    const err = new Error(
      'Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in server/.env.'
    );
    err.status = 500;
    throw err;
  }
}

/**
 * uploadImage — uploads a Buffer, file path, or data URI to Cloudinary.
 *
 * Matches the shared service contract:
 *   uploadImage(buffer|path) -> { url, publicId }
 *
 * @param {Buffer|string} input - File buffer, local path, or base64 data URI.
 * @param {object} [options] - Optional Cloudinary upload overrides (e.g. folder).
 * @returns {Promise<{ url: string, publicId: string }>}
 */
async function uploadImage(input, options = {}) {
  assertCloudinaryConfigured();

  const uploadOptions = {
    folder: options.folder || 'zipcrib',
    resource_type: 'image',
    ...options,
  };

  if (Buffer.isBuffer(input)) {
    return new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(uploadOptions, (err, result) => {
        if (err) return reject(err);
        return resolve({ url: result.secure_url, publicId: result.public_id });
      });
      stream.end(input);
    });
  }

  const result = await cloudinary.uploader.upload(input, uploadOptions);
  return { url: result.secure_url, publicId: result.public_id };
}

/**
 * deleteImage — deletes an image by publicId when replacing avatars or photos.
 */
async function deleteImage(publicId) {
  if (!publicId) return;
  assertCloudinaryConfigured();
  await cloudinary.uploader.destroy(publicId);
}

module.exports = { uploadImage, deleteImage };
