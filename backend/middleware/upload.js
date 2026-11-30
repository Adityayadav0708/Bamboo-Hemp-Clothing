const multer = require('multer');

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/gif'
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 8 * 1024 * 1024, // 8 MB per photo
    files: 10 // Up to 10 photos per batch
  },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      const err = new Error(`Unsupported image type (${file.mimetype}). Allowed: JPG, PNG, WebP, AVIF, GIF.`);
      err.statusCode = 400;
      err.code = 'INVALID_IMAGE_TYPE';
      return cb(err);
    }
    cb(null, true);
  }
});

function handleProductImagesUpload(req, res, next) {
  const uploader = upload.array('images', 10);
  uploader(req, res, (err) => {
    if (!err) return next();
    const status = err.code === 'LIMIT_FILE_SIZE' || err.code === 'LIMIT_FILE_COUNT' ? 400 : (err.statusCode || 400);
    return res.status(status).json({
      success: false,
      error: {
        code: err.code || 'UPLOAD_ERROR',
        message:
          err.code === 'LIMIT_FILE_SIZE'
            ? 'One or more images exceed the 8 MB size limit.'
            : err.code === 'LIMIT_FILE_COUNT'
            ? 'You can upload up to 10 images at a time.'
            : err.message
      }
    });
  });
}

module.exports = {
  handleProductImagesUpload
};
