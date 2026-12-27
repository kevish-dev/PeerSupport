import cloudinary, { getFolder } from '../config/cloudinary.js';
import { prisma } from '../config/database.js';

const timeout = 10_000;
const minute = 60_000;
const leaseDuration = 15 * minute;
const resourceTypes = new Set(['image', 'raw', 'video']);
let running = false;

export function accountUploadFolder(userId, subfolder = '') {
  return getFolder('user_' + userId, subfolder);
}

export async function queueAccountCloudinaryErasure(tx, userId) {
  const shortId = userId.slice(0, 8);
  const prefixes = [accountUploadFolder(userId), getFolder('mentor_' + userId, ''), getFolder('mentee_' + userId, '')];
  const shortIdInUse = await tx.user.findFirst({
    where: { id: { startsWith: shortId, not: userId } }, select: { id: true },
  });
  if (!shortIdInUse) {
    for (const prefix of ['user_', 'mentor_', 'mentee_']) prefixes.push(getFolder(prefix + shortId, ''));
  }
  // Allow the Search index to catch up with uploads that just completed.
  await tx.cloudinaryErasure.create({ data: { prefixes, nextAttemptAt: new Date(Date.now() + minute) } });
}

async function findOwnedAssets(prefixes) {
  // The expression uses only server-generated prefixes. Verify results again
  // with a case-sensitive, slash-terminated prefix before trusting an asset ID.
  if (prefixes.some(prefix => !/^[a-z0-9_./-]+\/$/i.test(prefix))) {
    throw new Error('Invalid Cloudinary upload namespace');
  }
  const scope = prefixes.map(prefix => 'public_id:' + prefix + '*').join(' OR ');
  const expression = 'type=upload AND (status=active OR status=deleted) AND (' + scope + ')';
  const assets = new Map();
  let cursor;
  do {
    const query = cloudinary.search.expression(expression).max_results(100);
    if (cursor) query.next_cursor(cursor);
    const { resources, next_cursor: nextCursor } = await query.execute({ timeout });
    for (const asset of resources) {
      if (asset.type !== 'upload' || !resourceTypes.has(asset.resource_type) || !asset.asset_id ||
          !prefixes.some(prefix => asset.public_id.startsWith(prefix))) continue;
      assets.set(asset.asset_id, {
        id: asset.asset_id, resourceType: asset.resource_type, backupOnly: asset.status === 'deleted',
      });
    }
    if (cursor && cursor === nextCursor) throw new Error('Cloudinary Search cursor did not advance');
    cursor = nextCursor;
  } while (cursor);
  return [...assets.values()];
}

async function eraseAsset(asset, { cloud_name: cloud, api_key: key, api_secret: secret }) {
  if (!resourceTypes.has(asset.resourceType) || !/^[a-z0-9_-]+$/i.test(asset.id)) {
    throw new Error('Invalid Cloudinary asset identifier');
  }
  const base = 'https://api.cloudinary.com/v1_1/' + encodeURIComponent(cloud);
  if (!asset.backupOnly) {
    // The installed SDK exposes destroy by public ID. Sign the documented
    // asset-ID variant with the SDK so a reused public ID can't be removed.
    const params = { asset_id: asset.id, invalidate: true, timestamp: Math.floor(Date.now() / 1000) };
    const signature = cloudinary.utils.api_sign_request(params, secret);
    const response = await fetch(base + '/' + asset.resourceType + '/destroy', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(timeout),
      body: new URLSearchParams({ ...params, signature, api_key: key }),
    });
    if (!response.ok) throw new Error('Cloudinary asset deletion failed');
    const { result } = await response.json();
    if (result !== 'ok' && result !== 'not found') throw new Error('Unexpected Cloudinary destroy result');
  }

  // The installed SDK accepts explicit version IDs only. The Admin API's all
  // flag also works after the original has already been removed.
  const backup = await fetch(base + '/resources/backup/' + encodeURIComponent(asset.id) + '?all=true', {
    method: 'DELETE', redirect: 'error', signal: AbortSignal.timeout(timeout),
    headers: { Authorization: 'Basic ' + Buffer.from(key + ':' + secret).toString('base64') },
  });
  if (!backup.ok && backup.status !== 404) throw new Error('Cloudinary backup deletion failed');
}

function retryAt(attempts) {
  return new Date(Date.now() + Math.min(60, 2 ** Math.min(attempts, 6)) * minute);
}

async function processErasure(job, config) {
  const nextAttemptAt = new Date(Date.now() + leaseDuration);
  const claimed = await prisma.cloudinaryErasure.updateMany({
    where: { id: job.id, nextAttemptAt: job.nextAttemptAt }, data: { nextAttemptAt },
  });
  if (!claimed.count) return;
  const claim = { id: job.id, nextAttemptAt };
  try {
    let assets = job.assets;
    if (job.prefixes.length) {
      assets = await findOwnedAssets(job.prefixes);
      // Persist immutable IDs before destroying originals so a backup failure
      // can be retried even when the asset no longer appears in a live listing.
      const saved = await prisma.cloudinaryErasure.updateMany({
        where: claim, data: { prefixes: [], assets },
      });
      if (!saved.count) return;
    }
    const batch = assets.slice(0, 5);
    const results = await Promise.allSettled(batch.map(asset => eraseAsset(asset, config)));
    const failed = batch.filter((_, index) => results[index].status === 'rejected');
    const remaining = [...assets.slice(batch.length), ...failed];
    if (!remaining.length) {
      await prisma.cloudinaryErasure.deleteMany({ where: claim });
    } else {
      await prisma.cloudinaryErasure.updateMany({
        where: claim,
        data: {
          assets: remaining,
          attempts: failed.length ? { increment: 1 } : 0,
          nextAttemptAt: failed.length ? retryAt(job.attempts) : new Date(),
        },
      });
      if (failed.length) console.warn('[Cloudinary] Account asset deletion will be retried');
    }
  } catch {
    await prisma.cloudinaryErasure.updateMany({
      where: claim, data: { attempts: { increment: 1 }, nextAttemptAt: retryAt(job.attempts) },
    });
    console.warn('[Cloudinary] Account cleanup will be retried');
  }
}

export async function runCloudinaryErasure() {
  const config = cloudinary.config();
  if (running || !config.cloud_name || !config.api_key || !config.api_secret) return;
  running = true;
  try {
    const jobs = await prisma.cloudinaryErasure.findMany({
      where: { nextAttemptAt: { lte: new Date() } }, orderBy: { nextAttemptAt: 'asc' }, take: 3,
    });
    for (const job of jobs) await processErasure(job, config);
  } finally {
    running = false;
  }
}
