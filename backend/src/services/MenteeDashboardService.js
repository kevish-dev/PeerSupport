import { prisma } from '../config/database.js';

/** How many top-rated mentors get scored before picking the best matches. */
const CANDIDATE_POOL = 60;

const TAG_MATCH_POINTS = 5;
const COLLEGE_MATCH_POINTS = 4;
const BIO_MATCH_POINTS = 1;

/** Words too common to carry any signal about what a mentee wants. */
const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'but', 'by', 'can', 'for', 'from',
  'get', 'have', 'help', 'how', 'i', 'in', 'is', 'it', 'me', 'my', 'need', 'of',
  'on', 'or', 'that', 'the', 'to', 'want', 'was', 'what', 'with', 'would', 'you',
]);

const tokenize = (text) =>
  String(text || '')
    .toLowerCase()
    .split(/[^a-z0-9+]+/)
    .filter((w) => w.length > 2 && !STOP_WORDS.has(w));

/** Goal keywords drawn from what the mentee wrote about themselves. */
function extractMenteeKeywords(profile) {
  if (!profile) return new Set();

  const words = [
    ...tokenize(profile.expectations),
    ...(profile.skillsets || []).flatMap(tokenize),
  ];

  return new Set(words);
}

/** Colleges the mentee is aiming for, so alumni rank higher. */
function extractTargetColleges(profile) {
  if (!profile) return new Set();

  const raw = profile.catHistory?.targetColleges || profile.education?.targetColleges;
  const list = Array.isArray(raw) ? raw : raw ? [raw] : [];

  return new Set(list.map((c) => String(c).toLowerCase().trim()).filter(Boolean));
}

function scoreMentor(mentor, keywords, targetColleges) {
  let score = 0;

  if (keywords.size > 0) {
    for (const tag of mentor.expertiseTags || []) {
      if (tokenize(tag).some((word) => keywords.has(word))) {
        score += TAG_MATCH_POINTS;
      }
    }

    const bioWords = new Set(tokenize(mentor.bio));
    for (const keyword of keywords) {
      if (bioWords.has(keyword)) score += BIO_MATCH_POINTS;
    }
  }

  if (targetColleges.size > 0) {
    const mentorColleges = [
      mentor.mbaCollege,
      mentor.pgCollegeProfile,
      mentor.ugCollegeProfile,
    ]
      .filter(Boolean)
      .map((c) => String(c).toLowerCase());

    for (const target of targetColleges) {
      if (mentorColleges.some((c) => c.includes(target) || target.includes(c))) {
        score += COLLEGE_MATCH_POINTS;
        break;
      }
    }
  }

  return score;
}

class MenteeDashboardService {
  async getSessions(menteeId) {
    const now = new Date();
    // Aggregate history in Postgres. Only the three visible bookings cross the wire.
    const [[stats], upcomingSessions] = await Promise.all([
      prisma.$queryRaw`
        SELECT count(*)::int AS "totalSessions",
               (count(*) FILTER (WHERE b.status = 'CONFIRMED'))::int AS "upcomingSessions",
               (COALESCE(sum(s."durationMinutes") FILTER (WHERE b.status = 'COMPLETED'), 0) / 60)::int AS "hoursLearned"
        FROM "Booking" b
        JOIN "MentorService" s ON s.id = b."mentorServiceId"
        WHERE b."menteeId" = ${menteeId}
          AND (b.status = 'COMPLETED' OR (b.status = 'CONFIRMED' AND b."endTime" > ${now}))`,
      prisma.$queryRaw`
        SELECT b.id, b."startTime", b."endTime", b."meetingLink",
               u.name AS "mentorName", u."profilePicture" AS "mentorPicture",
               COALESCE(NULLIF(s.title, ''), 'Session') AS "serviceType",
               COALESCE(NULLIF(s."durationMinutes", 0), 60) AS "durationMinutes"
        FROM "Booking" b
        JOIN "MentorService" s ON s.id = b."mentorServiceId"
        JOIN "MentorProfile" m ON m.id = b."mentorProfileId"
        JOIN "User" u ON u.id = m."userId"
        WHERE b."menteeId" = ${menteeId} AND b.status = 'CONFIRMED' AND b."endTime" > ${now}
        ORDER BY b."startTime", b.id LIMIT 3`,
    ]);
    return { stats, upcomingSessions };
  }

  /**
   * Keyword-based mentor suggestions.
   *
   * Scores approved mentors against the mentee's stated goals — expectations,
   * skillsets and target colleges — then falls back to reputation as a
   * tiebreaker so a mentee with an empty profile still gets sensible results.
   * Mentors the mentee has already booked are excluded.
   */
  async getRecommendedMentors(menteeId, take = 3) {
    const [profile, mentors] = await Promise.all([
      prisma.menteeProfile.findUnique({
        where: { userId: menteeId },
        select: { expectations: true, skillsets: true, education: true, catHistory: true },
      }),
      // Exclude booked candidates inside the database instead of reading every prior booking.
      prisma.$queryRaw`
        WITH candidates AS (
          SELECT m.id, m.bio, m."expertiseTags", m."pgCollegeProfile", m."ugCollegeProfile",
                 m.education #>> '{mba,college}' AS "mbaCollege", m."averageRating", m."totalSessions",
                 u.name, u."profilePicture"
          FROM "MentorProfile" m JOIN "User" u ON u.id = m."userId"
          WHERE m."approvalStatus" = 'APPROVED' AND m."isVerified"
            AND u.role = 'MENTOR' AND u."isActive" AND u."deletedAt" IS NULL
          ORDER BY m."averageRating" DESC, m.id LIMIT ${CANDIDATE_POOL}
        )
        SELECT * FROM candidates c
        WHERE NOT EXISTS (
          SELECT 1 FROM "Booking" b WHERE b."menteeId" = ${menteeId} AND b."mentorProfileId" = c.id
        )`,
    ]);

    const keywords = extractMenteeKeywords(profile);
    const targetColleges = extractTargetColleges(profile);

    const ranked = mentors
      .map((m) => ({ mentor: m, score: scoreMentor(m, keywords, targetColleges) }))
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        if (b.mentor.averageRating !== a.mentor.averageRating) {
          return b.mentor.averageRating - a.mentor.averageRating;
        }
        return b.mentor.totalSessions - a.mentor.totalSessions;
      })
      .slice(0, take);

    return ranked.map(({ mentor: m, score }) => ({
      id: m.id,
      name: m.name,
      profilePicture: m.profilePicture,
      pgCollege: m.mbaCollege || m.pgCollegeProfile,
      ugCollege: m.ugCollegeProfile,
      expertise: m.expertiseTags,
      rating: m.averageRating,
      totalSessions: m.totalSessions,
      matchScore: score,
    }));
  }
}

export default new MenteeDashboardService();
