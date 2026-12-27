import multer from 'multer';
import { uploadAccountAsset } from '../services/AccountUploadService.js';
import { recordExperienceError } from '../observability/userExperienceMetrics.js';

// ─── Multer: memory storage (files stay as buffers, never touch disk) ────────

const memoryStorage = multer.memoryStorage();

const createUploader = (allowedMimeTypes, errorMessage) =>
  multer({
    storage: memoryStorage,
    fileFilter: (_req, file, callback) => {
      if (!allowedMimeTypes.has(file.mimetype)) {
        callback(new Error(errorMessage));
        return;
      }
      callback(null, true);
    },
    limits: {
      fileSize: 10 * 1024 * 1024, // 10 MB
    },
  });

const createFieldAwareUploader = (mimeTypesByField, errorMessage) =>
  multer({
    storage: memoryStorage,
    fileFilter: (_req, file, callback) => {
      const allowedMimeTypes = mimeTypesByField[file.fieldname];
      if (!allowedMimeTypes || !allowedMimeTypes.has(file.mimetype)) {
        callback(new Error(errorMessage));
        return;
      }
      callback(null, true);
    },
    limits: {
      fileSize: 10 * 1024 * 1024, // 10 MB
    },
  });

const IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

const DOCUMENT_MIME_TYPES = new Set([
  ...IMAGE_MIME_TYPES,
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

const mentorUpload = createFieldAwareUploader(
  {
    profilePhoto: IMAGE_MIME_TYPES,
    collegeDocument: DOCUMENT_MIME_TYPES,
  },
  'Only JPG, PNG, WEBP, HEIC images (for profile photo) or PDF, DOC, DOCX files (for college document) are allowed'
);

const menteeUpload = createUploader(
  DOCUMENT_MIME_TYPES,
  'Only JPG, PNG, WEBP, HEIC images (for profile photo) or PDF, DOC, DOCX files (for resume) are allowed'
);

const mentorUploadFieldsHandler = mentorUpload.fields([
  { name: 'profilePhoto', maxCount: 1 },
  { name: 'collegeDocument', maxCount: 1 },
]);

const menteeUploadFieldsHandler = menteeUpload.fields([
  { name: 'profilePhoto', maxCount: 1 },
  { name: 'resume', maxCount: 1 },
]);

// ─── Middleware: Mentor profile uploads ──────────────────────────────────────

const mentorProfileUpload = (req, res, next) => {
  mentorUploadFieldsHandler(req, res, async (error) => {
    if (error) {
      recordExperienceError(res, error);
      return res.status(400).json({
        success: false,
        message: error.message || 'File upload failed',
      });
    }

    const profilePhoto = req.files?.profilePhoto?.[0];
    const collegeDocument = req.files?.collegeDocument?.[0];

    // Nothing to upload → carry on
    if (!profilePhoto && !collegeDocument) {
      req.uploadedFiles = {};
      return next();
    }

    try {
      const [profilePhotoUrl, collegeDocumentUrl] = await Promise.all([
        profilePhoto && uploadAccountAsset(req.user.id, profilePhoto.buffer, 'avatar', {
          format: 'webp', transformation: [{ quality: 100 }],
        }),
        collegeDocument && uploadAccountAsset(req.user.id, collegeDocument.buffer, 'pdfs'),
      ]);
      req.uploadedFiles = {
        ...(profilePhotoUrl && { profilePhotoUrl }),
        ...(collegeDocumentUrl && { collegeDocumentUrl }),
      };
      next();
    } catch (uploadError) {
      recordExperienceError(res, uploadError);
      if (uploadError.statusCode === 409) {
        return res.status(409).json({ success: false, message: uploadError.message });
      }
      console.error('[Cloudinary] Mentor profile upload failed');
      return res.status(500).json({
        success: false,
        message: 'Cloud upload failed. Please try again.',
      });
    }
  });
};

// ─── Middleware: Mentee profile uploads ──────────────────────────────────────

const menteeProfileUpload = (req, res, next) => {
  menteeUploadFieldsHandler(req, res, async (error) => {
    if (error) {
      recordExperienceError(res, error);
      return res.status(400).json({
        success: false,
        message: error.message || 'File upload failed',
      });
    }

    const profilePhoto = req.files?.profilePhoto?.[0];
    const resume = req.files?.resume?.[0];

    // Nothing to upload → carry on
    if (!profilePhoto && !resume) {
      req.uploadedFiles = {};
      return next();
    }

    try {
      const [profilePhotoUrl, resumeUrl] = await Promise.all([
        profilePhoto && uploadAccountAsset(req.user.id, profilePhoto.buffer, 'avatar', {
          format: 'webp', transformation: [{ quality: 100 }],
        }),
        resume && uploadAccountAsset(req.user.id, resume.buffer, 'pdfs'),
      ]);
      req.uploadedFiles = {
        ...(profilePhotoUrl && { profilePhotoUrl }),
        ...(resumeUrl && { resumeUrl }),
      };
      next();
    } catch (uploadError) {
      recordExperienceError(res, uploadError);
      if (uploadError.statusCode === 409) {
        return res.status(409).json({ success: false, message: uploadError.message });
      }
      console.error('[Cloudinary] Mentee profile upload failed');
      return res.status(500).json({
        success: false,
        message: 'Cloud upload failed. Please try again.',
      });
    }
  });
};

export { mentorProfileUpload, menteeProfileUpload };
