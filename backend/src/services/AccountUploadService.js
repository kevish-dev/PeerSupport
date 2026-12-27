import { randomUUID } from 'node:crypto';
import cloudinary from '../config/cloudinary.js';
import { prisma } from '../config/database.js';
import { operationError } from '../utils/operationError.js';
import { accountUploadFolder } from './CloudinaryErasureService.js';

export async function uploadAccountAsset(userId, buffer, subfolder, options = {}) {
  const result = await new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream({
      ...options,
      folder: accountUploadFolder(userId, subfolder),
      public_id: randomUUID(),
      overwrite: false,
      resource_type: 'image',
      timeout: 30_000,
    }, (error, asset) => error ? reject(error) : resolve(asset));
    stream.end(buffer);
  });

  // Uploads authorized before a deletion may finish after it commits. Put
  // those files on the same durable queue, even if the folder was swept.
  const available = await prisma.$transaction(async (tx) => {
    const [user] = await tx.$queryRaw`
      SELECT id FROM "User" WHERE id = ${userId} AND "isActive" AND "deletedAt" IS NULL FOR KEY SHARE
    `;
    if (user) return true;
    await tx.cloudinaryErasure.create({
      data: { prefixes: [], assets: [{ id: result.asset_id, resourceType: result.resource_type }] },
    });
    return false;
  });
  if (!available) throw operationError(409, 'The account is no longer available');
  return result.secure_url;
}
