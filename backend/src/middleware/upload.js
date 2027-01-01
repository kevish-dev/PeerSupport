import multer from 'multer';
import { destroyAsset } from '../config/cloudinary.js';
import { uploadAccountAsset } from '../services/AccountUploadService.js';
import { recordExperienceError } from '../observability/userExperienceMetrics.js';

const IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']);
const DOCUMENT_MIME_TYPES = new Set([
  ...IMAGE_MIME_TYPES,
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

const label = field => ({
  profilePhoto: 'profile photo', resume: 'resume', collegeDocument: 'college document',
})[field] || 'file';

function rejectFile(res, error) {
  recordExperienceError(res, error);
  const file = label(error.field);
  if (error.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({
      success: false, code: error.code, message: `Choose a ${file} under 10 MB.`,
    });
  }
  if (error.code === 'UNSUPPORTED_FILE_TYPE') {
    return res.status(415).json({
      success: false, code: error.code,
      message: error.field === 'profilePhoto'
        ? 'Choose a JPG, PNG, WebP, HEIC or HEIF profile photo.'
        : `Choose a PDF, DOC, DOCX or supported image for your ${file}.`,
    });
  }
  return res.status(400).json({ success: false, message: 'Invalid profile upload. Select each file again.' });
}

function rejectStorage(res, error, field) {
  recordExperienceError(res, error);
  const file = label(field);
  if (error.statusCode === 409) {
    return res.status(409).json({ success: false, message: error.message });
  }
  if (error.http_code === 413 || /file size too large|file too large/i.test(error.message)) {
    return res.status(413).json({
      success: false, code: 'STORAGE_SIZE_LIMIT',
      message: `Your ${file} exceeds the storage provider's size limit. Choose a smaller file.`,
    });
  }
  if (error.http_code === 420 || error.http_code === 429) {
    return res.status(429).json({ success: false, message: 'Too many uploads. Wait a minute and try again.' });
  }
  if (error.http_code === 504 || error.code === 'ETIMEDOUT' || error.name === 'TimeoutError') {
    return res.status(504).json({
      success: false, code: 'STORAGE_TIMEOUT', message: `Your ${file} upload timed out. Please try again.`,
    });
  }
  if (error.http_code === 400 && /invalid image|unsupported image|invalid file|unsupported file/i.test(error.message)) {
    return res.status(422).json({ success: false, message: `The storage service couldn't read your ${file}. Choose another file.` });
  }
  return res.status(502).json({ success: false, message: `The storage service couldn't save your ${file}. Please try again later.` });
}

function profileUpload(documentField) {
  const parseFiles = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024 },
    fileFilter(_req, file, callback) {
      const types = file.fieldname === 'profilePhoto' ? IMAGE_MIME_TYPES : DOCUMENT_MIME_TYPES;
      if (!types.has(file.mimetype)) {
        return callback(Object.assign(new Error('Unsupported file type'), {
          code: 'UNSUPPORTED_FILE_TYPE', field: file.fieldname,
        }));
      }
      callback(null, true);
    },
  }).fields([{ name: 'profilePhoto', maxCount: 1 }, { name: documentField, maxCount: 1 }]);

  return (req, res, next) => {
    parseFiles(req, res, async (error) => {
      if (error) return rejectFile(res, error);
      const files = [req.files?.profilePhoto?.[0], req.files?.[documentField]?.[0]].filter(Boolean);
      const empty = files.find(file => !file.size);
      if (empty) {
        return res.status(400).json({ success: false, message: `Your ${label(empty.fieldname)} is empty. Choose another file.` });
      }
      req.uploadedFiles = {};
      if (!files.length) return next();

      const results = await Promise.allSettled(files.map(file => file.fieldname === 'profilePhoto'
        ? uploadAccountAsset(req.user.id, file.buffer, 'avatar', {
            format: 'webp', transformation: [{ quality: 100 }],
          })
        : uploadAccountAsset(req.user.id, file.buffer, 'pdfs')));
      const failed = results.findIndex(result => result.status === 'rejected');
      if (failed !== -1) {
        // A failed combined request must not leave the other new upload unattached.
        await Promise.allSettled(results.filter(r => r.status === 'fulfilled').map(r => destroyAsset(r.value)));
        return rejectStorage(res, results[failed].reason, files[failed].fieldname);
      }
      results.forEach((result, index) => {
        req.uploadedFiles[files[index].fieldname + 'Url'] = result.value;
      });
      next();
    });
  };
}

export const mentorProfileUpload = profileUpload('collegeDocument');
export const menteeProfileUpload = profileUpload('resume');
