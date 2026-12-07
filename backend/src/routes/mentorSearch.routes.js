import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/database.js';
import { respond } from '../utils/controllerResponse.js';

const router = Router();

const visible = {
  searchProfileEnabled: true,
  approvalStatus: 'APPROVED',
  isVerified: true,
  user: { role: 'MENTOR', isActive: true, deletedAt: null },
};

const listQuery = z.object({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(100),
});
const topics = {
  cat: ['CAT', 'preparation strategy', 'mentorship', 'study plan'],
  interviews: ['interview', 'mock PI', 'WAT', 'GDPI'],
};
const serviceSelect = { id: true, title: true, description: true, price: true, durationMinutes: true };

router.get('/offers/:topic', (req, res) => respond(res, {
  action: async () => {
    const topic = z.enum(['cat', 'interviews']).parse(req.params.topic);
    const offers = await prisma.mentorService.findMany({
      where: {
        isActive: true,
        mentorProfile: visible,
        OR: topics[topic].flatMap((term) => [
          { title: { contains: term, mode: 'insensitive' } },
          { description: { contains: term, mode: 'insensitive' } },
        ]),
      },
      select: {
        ...serviceSelect,
        mentorProfile: { select: { id: true, user: { select: { name: true } } } },
      },
      take: 8,
      orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
    });
    return { offers };
  },
}));

router.get('/', (req, res) => respond(res, {
  action: async () => {
    const { page, limit } = listQuery.parse(req.query);
    const [profiles, total] = await Promise.all([
      prisma.mentorProfile.findMany({
        where: visible,
        select: {
          id: true,
          updatedAt: true,
          mentorServices: {
            where: { isActive: true }, orderBy: { updatedAt: 'desc' }, take: 1, select: { updatedAt: true },
          },
        },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { id: 'asc' },
      }),
      prisma.mentorProfile.count({ where: visible }),
    ]);
    return {
      profiles: profiles.map(({ id, updatedAt, mentorServices }) => ({
        id,
        updatedAt: mentorServices[0]?.updatedAt > updatedAt ? mentorServices[0].updatedAt : updatedAt,
      })),
      page, limit, total,
    };
  },
}));

router.get('/:id', (req, res) => {
  // Consent and eligibility are checked for every profile request.
  res.set('Cache-Control', 'no-store');
  return respond(res, {
    action: async () => {
      const id = z.uuid().safeParse(req.params.id);
      const profile = id.success ? await prisma.mentorProfile.findFirst({
        where: { id: id.data, ...visible },
        select: {
          id: true, bio: true, expertiseTags: true, education: true, pgCollegeProfile: true, ugCollegeProfile: true,
          createdAt: true, updatedAt: true,
          user: { select: { name: true, profilePicture: true } },
          mentorServices: {
            where: { isActive: true }, orderBy: [{ price: 'asc' }, { id: 'asc' }],
            select: { ...serviceSelect, updatedAt: true },
          },
        },
      }) : null;
      if (!profile) throw Object.assign(new Error('Mentor not found'), { statusCode: 404 });
      return {
        profile: {
          id: profile.id,
          name: profile.user.name,
          image: profile.user.profilePicture,
          bio: profile.bio,
          expertise: profile.expertiseTags,
          mbaCollege: profile.education?.mba?.college || profile.pgCollegeProfile?.split('|')[0],
          undergraduateCollege: profile.education?.undergraduate?.college || profile.ugCollegeProfile?.split('|')[0],
          createdAt: profile.createdAt,
          updatedAt: new Date(Math.max(+profile.updatedAt, ...profile.mentorServices.map(({ updatedAt }) => +updatedAt))),
          services: profile.mentorServices.map(({ updatedAt, ...service }) => service),
        },
      };
    },
  });
});

export default router;
