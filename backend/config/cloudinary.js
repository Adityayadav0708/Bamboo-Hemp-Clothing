const { v2: cloudinary } = require('cloudinary');

function getCloudinaryCredentials() {
  return {
    cloud_name: (process.env.CLOUDINARY_CLOUD_NAME || '').trim(),
    api_key: (process.env.CLOUDINARY_API_KEY || '').trim(),
    api_secret: (process.env.CLOUDINARY_API_SECRET || '').trim()
  };
}

function isCloudinaryConfigured() {
  const { cloud_name, api_key, api_secret } = getCloudinaryCredentials();
  return Boolean(cloud_name && api_key && api_secret);
}

function configureCloudinary() {
  if (!isCloudinaryConfigured()) return false;
  cloudinary.config({
    ...getCloudinaryCredentials(),
    secure: true
  });
  return true;
}

function getCloudinaryPublicStatus() {
  const { cloud_name } = getCloudinaryCredentials();
  return {
    configured: isCloudinaryConfigured(),
    cloudName: cloud_name || null,
    folder: process.env.CLOUDINARY_FOLDER || 'bamboo-hemp/products'
  };
}

function uploadBufferToCloudinary(buffer, options = {}) {
  if (!configureCloudinary()) {
    const err = new Error(
      'Cloudinary credentials are missing. Add CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET to backend/.env.'
    );
    err.statusCode = 503;
    err.code = 'CLOUDINARY_NOT_CONFIGURED';
    return Promise.reject(err);
  }

  return new Promise((resolve, reject) => {
    const folder = options.folder || process.env.CLOUDINARY_FOLDER || 'bamboo-hemp/products';
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: 'image',
        transformation: [{ quality: 'auto', fetch_format: 'auto' }]
      },
      (error, result) => {
        if (error) return reject(error);
        resolve({
          url: result.secure_url,
          publicId: result.public_id,
          width: result.width,
          height: result.height,
          format: result.format
        });
      }
    );

    stream.end(buffer);
  });
}

async function deleteFromCloudinary(publicId) {
  if (!publicId || !configureCloudinary()) return null;
  try {
    return await cloudinary.uploader.destroy(publicId, { resource_type: 'image' });
  } catch (err) {
    console.warn('[Cloudinary] Cleanup failed for', publicId, err.message);
    return null;
  }
}

module.exports = {
  isCloudinaryConfigured,
  getCloudinaryPublicStatus,
  uploadBufferToCloudinary,
  deleteFromCloudinary
};
