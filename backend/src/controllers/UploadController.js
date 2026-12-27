import { uploadAccountAsset } from '../services/AccountUploadService.js';

const IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

export const uploadSingleFile = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No file uploaded' });
    }

    const requestedFolder = req.body.folder;
    const allowedFolders = new Set(['avatar', 'general', 'documents']);
    const folder = allowedFolders.has(requestedFolder) ? requestedFolder : 'general';
    const isImage = IMAGE_MIME_TYPES.has(req.file.mimetype);

    // Images are normalised to webp. PDFs/DOCs are uploaded as resource_type
    // 'image' too — Cloudinary blocks unsigned public delivery of 'raw' files
    // (PDF/ZIP) by default as an anti-abuse measure, which would make every
    // resume/SOP link 401 in production. 'image' delivery has no such
    // restriction and still serves the original file unmodified.
    const url = await uploadAccountAsset(req.user.id, req.file.buffer, isImage ? folder : 'documents',
      isImage ? { format: 'webp' } : {});
    return res.status(200).json({ success: true, url, message: 'File uploaded successfully' });
  } catch (error) {
    if (error.statusCode === 409) return res.status(409).json({ success: false, message: error.message });
    console.error('[Cloudinary] Direct upload failed');
    return res.status(500).json({ success: false, message: 'Cloud upload failed' });
  }
};
