/**
 * Content Service
 *
 * Blog/resources, FAQs and testimonials. Public reads only ever return
 * published rows; admin reads return everything.
 */

import { prisma } from '../config/database.js';
import { notifySearchIndex } from './SearchIndexService.js';

const collectionPaths = new Map([
  ['Interview Experiences', '/resources/mba-interview-experiences'],
  ['Student Stories', '/student-stories'],
]);

function notifyArticleIndex(post, previousTags = []) {
  const collections = [...(post.tags || []), ...previousTags].map((tag) => collectionPaths.get(tag)).filter(Boolean);
  notifySearchIndex('/resources', '/resources/' + post.slug, ...collections);
}

const createServiceError = (statusCode, message) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

async function validateTestimonial(data, existing) {
  const isPublished = data.isPublished ?? existing?.isPublished;
  const consent = data.publicationConsent ?? existing?.publicationConsent;
  const sessionType = data.sessionType === undefined ? existing?.sessionType : data.sessionType;
  if (isPublished && (!consent || !sessionType)) {
    throw createServiceError(400, 'Add a session type and confirm publication consent before publishing.');
  }

  if (data.bookingId && data.bookingId !== existing?.bookingId) {
    const booking = await prisma.booking.findUnique({ where: { id: data.bookingId }, select: { status: true } });
    if (booking?.status !== 'COMPLETED') {
      throw createServiceError(400, 'Choose a completed booking to verify this session.');
    }
  }
}

/** URL-safe slug; a short suffix keeps same-titled posts from colliding. */
const slugify = (title) => {
  const base = String(title)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
  return base || 'post';
};

/** ~200 wpm, rounded up, floor of 1. */
const estimateReadingMinutes = (content) => {
  const words = String(content || '').trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
};

const mapPost = (post, { includeContent = true } = {}) => ({
  id: post.id,
  slug: post.slug,
  title: post.title,
  excerpt: post.excerpt,
  ...(includeContent ? { content: post.content } : {}),
  coverImageUrl: post.coverImageUrl,
  tags: post.tags,
  status: post.status,
  readingMinutes: post.readingMinutes,
  publishedAt: post.publishedAt,
  updatedAt: post.updatedAt,
  createdAt: post.createdAt,
  authorName: post.author?.name ?? null,
});

class ContentService {
  // ─── Blog ────────────────────────────────────────────────────────────────

  async listPosts({ page = 1, limit = 9, tag, search, includeDrafts = false } = {}) {
    const where = includeDrafts ? {} : { status: 'PUBLISHED' };

    if (tag) where.tags = { has: tag };
    if (search) {
      where.OR = [
        { title: { contains: search, mode: 'insensitive' } },
        { excerpt: { contains: search, mode: 'insensitive' } },
      ];
    }

    const take = Math.min(100, Math.max(1, Math.trunc(Number(limit)) || 9));
    const currentPage = Math.min(10000, Math.max(1, Math.trunc(Number(page)) || 1));
    const skip = (currentPage - 1) * take;

    const [posts, total] = await Promise.all([
      prisma.blogPost.findMany({
        where,
        orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }, { id: 'asc' }],
        skip,
        take,
        include: { author: { select: { name: true } } },
      }),
      prisma.blogPost.count({ where }),
    ]);

    return {
      posts: posts.map((p) => mapPost(p, { includeContent: false })),
      total,
      page: currentPage,
      limit: take,
    };
  }

  async getPostBySlug(slug, { includeDrafts = false } = {}) {
    const post = await prisma.blogPost.findUnique({
      where: { slug },
      include: { author: { select: { name: true } } },
    });

    if (!post || (!includeDrafts && post.status !== 'PUBLISHED')) {
      throw createServiceError(404, 'Article not found');
    }

    return mapPost(post);
  }

  /** Distinct tags across published posts, for the blog filter bar. */
  async listTags() {
    const posts = await prisma.blogPost.findMany({
      where: { status: 'PUBLISHED' },
      select: { tags: true },
    });

    return [...new Set(posts.flatMap((p) => p.tags))].sort();
  }

  async createPost(authorId, data) {
    const slug = await this._uniqueSlug(slugify(data.slug || data.title));

    const post = await prisma.blogPost.create({
      data: {
        slug,
        title: data.title,
        excerpt: data.excerpt || null,
        content: data.content,
        coverImageUrl: data.coverImageUrl || null,
        tags: data.tags || [],
        authorId,
        status: data.status || 'DRAFT',
        readingMinutes: estimateReadingMinutes(data.content),
        publishedAt: data.status === 'PUBLISHED' ? new Date() : null,
      },
      include: { author: { select: { name: true } } },
    });

    if (post.status === 'PUBLISHED') notifyArticleIndex(post);
    return mapPost(post);
  }

  async updatePost(id, data) {
    const existing = await prisma.blogPost.findUnique({ where: { id } });
    if (!existing) throw createServiceError(404, 'Article not found');

    // Stamp publishedAt the first time a post actually goes live.
    const goingLive = data.status === 'PUBLISHED' && existing.status !== 'PUBLISHED';

    const post = await prisma.blogPost.update({
      where: { id },
      data: {
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.excerpt !== undefined ? { excerpt: data.excerpt } : {}),
        ...(data.content !== undefined
          ? { content: data.content, readingMinutes: estimateReadingMinutes(data.content) }
          : {}),
        ...(data.coverImageUrl !== undefined ? { coverImageUrl: data.coverImageUrl } : {}),
        ...(data.tags !== undefined ? { tags: data.tags } : {}),
        ...(data.status !== undefined ? { status: data.status } : {}),
        ...(goingLive ? { publishedAt: new Date() } : {}),
      },
      include: { author: { select: { name: true } } },
    });

    if (existing.status === 'PUBLISHED' || post.status === 'PUBLISHED') {
      notifyArticleIndex(post, existing.tags);
    }
    return mapPost(post);
  }

  async deletePost(id) {
    const post = await prisma.blogPost.delete({ where: { id }, select: { status: true, slug: true, tags: true } }).catch(() => {
      throw createServiceError(404, 'Article not found');
    });
    if (post.status === 'PUBLISHED') notifyArticleIndex(post);
    return { id };
  }

  async _uniqueSlug(base) {
    const reserved = [
      'iim-interview-preparation', 'cat-study-plan', 'mba-interview-questions', 'mba-interview-experiences',
      'cat-percentile-checker', 'mba-profile-checklist', 'gdpi-wat-preparation',
    ];
    if (reserved.includes(base)) base += '-article';
    const taken = await prisma.blogPost.findUnique({ where: { slug: base }, select: { id: true } });
    if (!taken) return base;
    return `${base}-${Date.now().toString(36).slice(-4)}`;
  }

  // ─── FAQ ─────────────────────────────────────────────────────────────────

  async listFaqs({ includeUnpublished = false } = {}) {
    const faqs = await prisma.faq.findMany({
      where: includeUnpublished ? {} : { isPublished: true },
      orderBy: [{ category: 'asc' }, { sortOrder: 'asc' }, { createdAt: 'asc' }],
    });

    return faqs;
  }

  async createFaq(data) {
    const faq = await prisma.faq.create({ data });
    if (faq.isPublished) notifySearchIndex('/faq');
    return faq;
  }

  async updateFaq(id, data) {
    const existing = await prisma.faq.findUnique({ where: { id }, select: { isPublished: true } });
    if (!existing) throw createServiceError(404, 'FAQ not found');
    const faq = await prisma.faq.update({ where: { id }, data });
    if (existing.isPublished || faq.isPublished) notifySearchIndex('/faq');
    return faq;
  }

  async deleteFaq(id) {
    const faq = await prisma.faq.delete({ where: { id }, select: { isPublished: true } }).catch(() => {
      throw createServiceError(404, 'FAQ not found');
    });
    if (faq.isPublished) notifySearchIndex('/faq');
    return { id };
  }

  // ─── Testimonials ────────────────────────────────────────────────────────

  async listTestimonials({ includeUnpublished = false, limit } = {}) {
    const orderBy = [{ sortOrder: 'asc' }, { createdAt: 'desc' }, { id: 'asc' }];
    if (includeUnpublished) return prisma.testimonial.findMany({ orderBy });

    const testimonials = await prisma.testimonial.findMany({
      where: { isPublished: true, publicationConsent: true, sessionType: { not: null } },
      orderBy,
      take: limit,
      select: {
        id: true,
        authorName: true,
        authorRole: true,
        authorImageUrl: true,
        quote: true,
        rating: true,
        sessionType: true,
        booking: { select: { status: true } },
      },
    });

    return testimonials.map(({ booking, ...item }) => ({
      ...item,
      verifiedSession: booking?.status === 'COMPLETED',
    }));
  }

  async createTestimonial(data) {
    await validateTestimonial(data);
    return prisma.testimonial.create({ data });
  }

  async updateTestimonial(id, data) {
    const existing = await prisma.testimonial.findUnique({
      where: { id },
      select: { isPublished: true, publicationConsent: true, sessionType: true, bookingId: true },
    });
    if (!existing) throw createServiceError(404, 'Testimonial not found');
    await validateTestimonial(data, existing);
    return prisma.testimonial.update({ where: { id }, data });
  }

  async deleteTestimonial(id) {
    await prisma.testimonial.delete({ where: { id } }).catch(() => {
      throw createServiceError(404, 'Testimonial not found');
    });
    return { id };
  }
}

export default new ContentService();
