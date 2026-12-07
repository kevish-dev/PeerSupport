import { prisma } from '../config/database.js';

const eligiblePath = /^\/(?:resources(?:\/[a-z0-9-]+)?|mentors\/[a-f0-9-]{36}|find-mentors|cat-mentorship|cat-mock-analysis|mba-mock-interviews|student-stories|faq)$/i;

function configuration() {
  const key = process.env.INDEXNOW_KEY;
  if (!process.env.SEO_SITE_URL || !/^[a-zA-Z0-9-]{8,128}$/.test(key || '')) return null;
  try {
    const site = new URL(process.env.SEO_SITE_URL);
    return site.protocol === 'https:' ? { key, site } : null;
  } catch {
    return null;
  }
}

export function searchIndexVerificationKey(_req, res) {
  res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' });
  const { key } = configuration() || {};
  if (!key) return res.sendStatus(404);
  return res.type('text/plain').send(key);
}

export function notifySearchIndex(...paths) {
  const config = configuration();
  if (!config) return;
  const urlList = [...new Set(paths)].filter((path) => eligiblePath.test(path))
    .map((path) => new URL(path, config.site.origin).href);
  if (!urlList.length) return;

  void fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({
      host: config.site.hostname,
      key: config.key,
      keyLocation: new URL('/indexnow-key.txt', config.site.origin).href,
      urlList,
    }),
    signal: AbortSignal.timeout(4000),
  }).then((response) => {
    if (!response.ok) console.warn('[SearchIndex] IndexNow submission returned', response.status);
    if (response.body) return response.body.cancel();
  }).catch(() => console.warn('[SearchIndex] IndexNow submission unavailable'));
}

export function notifyMentorIndex(id) {
  notifySearchIndex('/mentors/' + id, '/find-mentors', '/cat-mentorship', '/mba-mock-interviews');
}

export async function notifyPublishedMentor(id) {
  if (!configuration()) return;
  try {
    const profile = await prisma.mentorProfile.findFirst({
      where: { id, searchProfileEnabled: true, approvalStatus: 'APPROVED', isVerified: true,
        user: { role: 'MENTOR', isActive: true, deletedAt: null } },
      select: { id: true },
    });
    if (profile) notifyMentorIndex(profile.id);
  } catch (error) {
    console.warn('[SearchIndex] Could not check mentor eligibility', error.code || error.name);
  }
}
