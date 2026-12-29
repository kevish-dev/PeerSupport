const afterCat = {
  slug: "after-cat",
  publishedAt: "2026-12-24",
  updatedAt: "2026-12-28",
  title: "CAT is over. But your MBA journey has just begun.",
  excerpt: "After CAT 2026, check your overall and sectional percentiles against each school’s cutoffs, record application deadlines and start interview practice.",
  readingMinutes: "8–9",
  journal: "The Post-CAT Journal · CAT 2026–27",
  artwork: "/blogs/after-cat.jpg",
  cover: { width: 1400, height: 717, alt: "A student looks across a campus courtyard framed by arches." },
};

const journalPosts = [
  afterCat,
  {
    slug: "shortlisting-business-schools",
    publishedAt: "2026-12-22",
    updatedAt: "2026-12-28",
    title: "IIM shortlisting. Your CAT score is not the whole story.",
    excerpt: "Two applicants with the same CAT percentile can get different interview calls. IIMs set their own sectional cutoffs and weigh academic records and work experience differently.",
    readingMinutes: "9–11",
    journal: "The MBA Journal · CAT 2026–27",
    caption: "A candidate’s academic record, work experience and CAT performance all feature in IIM shortlisting policies. Illustration for Peer Support.",
    artwork: "/blogs/iim-shortlisting.webp",
    cover: { width: 1983, height: 793, alt: "An applicant approaches a business school beneath symbols for academics, test scores and work experience." },
  },
  {
    slug: "gap-years-academics-work-experience",
    publishedAt: "2026-12-02",
    updatedAt: "2026-12-24",
    title: "How to Explain Gap Years, Low Academics and Work Experience",
    excerpt: "When an MBA interviewer asks about a gap year or low grades, explain what happened, what you did next and what evidence shows that something changed.",
    readingMinutes: "10–12",
    journal: "The MBA Interview Journal · GDPI Preparation",
    caption: "A profile is more than a sequence of scores and dates. It is a record of choices, circumstances and what you did next. Illustration for Peer Support.",
    artwork: "/blogs/gap-years.webp",
    cover: { width: 1983, height: 793, alt: "A student looks through three windows showing a journey, a stack of books and a workplace." },
  },
  {
    slug: "iim-final-admission-score-calculation",
    publishedAt: "2026-12-27",
    title: "How Do IIMs Calculate Your Final Admission Score?",
    excerpt: "Each IIM combines weighted scores for the interview, CAT and other assessments. Compare five formulas and follow a worked example that adds up to 77 out of 100.",
    description: "Understand how IIMs calculate final admission scores. Compare CAT, PI, WAT, academics, work experience and diversity weightages across leading IIMs.",
    readingMinutes: "9–11",
    journal: "The MBA Journal · IIM Admissions",
    artwork: "/blogs/iim-admission-score-illustration.webp",
    portraitArtwork: "/blogs/iim-admission-score-portrait.webp",
    cover: { width: 1672, height: 941, alt: "An MBA applicant reviews a chart of admission score components outside an IIM campus." },
  },
].map(post => ({
  ...post,
  id: post.slug,
  authorName: "Akshit Chawla",
  authorHref: "/find-mentors",
  authorBio: "is an MBA graduate from IIT Madras whose work spans finance, technology and business strategy. He has worked across product marketing, financial research and competitive intelligence, examining how businesses create value, compete and evolve.",
  editorName: "Sandeep Singh",
}));

const companions = [
  ["review-a-cat-mock", "The second life of a CAT mock", "Review a CAT mock by comparing one wrong answer with a correct answer that took too long. Look for the decision that cost you marks or time.", "2026-11-30", "Concentric circles around a sun above green hills."],
  ["why-an-mba", "What sits behind ‘Why an MBA?’", "Start your MBA interview answer with a decision you struggled to make. Explain which skill you needed and how you would use it in your next role.", "2026-11-28", "An open arch casts a path of light across a hillside."],
  ["writing-your-sop", "The small scene that makes an SOP yours", "For your MBA statement of purpose, pick one decision. Describe what you noticed, how you acted and what you learned from the result.", "2026-11-26", "Overlapping sheets of paper against a sunset."],
  ["campus-conversations", "Ask about an ordinary Tuesday", "Ask a current MBA student to describe a typical weekday. Find out which classes, club meetings and recruiting commitments shape their schedule.", "2026-11-24", "A sunset seen through four campus arches."],
].map(([slug, title, excerpt, publishedAt, alt]) => ({
  id: slug, slug, title, excerpt, publishedAt, readingMinutes: 2,
  authorName: "PeerSupport Editorial Desk",
  authorType: "Organization",
  artwork: `/blogs/${slug}.svg`,
  cover: { width: 1600, height: 900, alt },
}));

const whyMba = {
  id: "why-mba-interview-question",
  slug: "why-mba-interview-question",
  publishedAt: "2026-12-23",
  updatedAt: "2026-12-27",
  title: "Why MBA? The question that can make or break your interview.",
  excerpt: "To answer “Why MBA?”, connect a decision from your past to a skill you need, the role you want and a specific opportunity at your target school.",
  authorName: "Peer Support Editorial Desk",
  authorType: "Organization",
  readingMinutes: "9–11",
  journal: "The MBA Interview Journal · GDPI Preparation",
  caption: "The interview is not a performance of certainty. It is a chance to explain the reasoning behind a consequential decision. Illustration for Peer Support.",
  artwork: "/blogs/why-mba-interview-question.jpg",
  cover: { width: 1500, height: 1000, alt: "An MBA applicant speaks with two interviewers across a table." },
};

export const featuredBlogs = [journalPosts[0], journalPosts[1], whyMba, ...journalPosts.slice(2)];
export const blogs = [...featuredBlogs, ...companions];

export function findLocalBlog(slug) {
  return blogs.find(blog => blog.slug === slug);
}

export const bookmarkKey = (userId, slug) => `peersupport:blog:${userId}:${slug}`;
