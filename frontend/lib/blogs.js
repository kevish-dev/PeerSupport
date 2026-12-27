const afterCat = {
  slug: "after-cat",
  publishedAt: "2026-12-24",
  title: "CAT is over. But your MBA journey has just begun.",
  excerpt: "The exam is behind you. Ahead lies a quieter, more consequential test: understanding your options, preparing to be known, and choosing where you will grow.",
  readingMinutes: "8–9",
  journal: "The Post-CAT Journal · CAT 2026–27",
  artwork: "/blogs/after-cat.jpg",
};

const journalPosts = [
  afterCat,
  {
    slug: "shortlisting-business-schools",
    publishedAt: "2026-12-22",
    title: "IIM shortlisting. Your CAT score is not the whole story.",
    excerpt: "The result is approaching. Before you judge your chances through a single percentile, understand how IIMs evaluate the candidate behind it.",
    readingMinutes: "9–11",
    journal: "The MBA Journal · CAT 2026–27",
    caption: "The conversation after CAT changes: from predicting a percentile to understanding the complete application. Illustration for Peer Support.",
    artwork: "/blogs/iim-shortlisting.webp",
  },
  {
    slug: "gap-years-academics-work-experience",
    publishedAt: "2026-12-02",
    title: "How to Explain Gap Years, Low Academics and Work Experience",
    excerpt: "Your profile does not need a perfect past. It needs an honest explanation, a sense of ownership and a credible direction.",
    readingMinutes: "10–12",
    journal: "The MBA Interview Journal · GDPI Preparation",
    caption: "A profile is more than a sequence of scores and dates. It is a record of choices, circumstances and what you did next. Illustration for Peer Support.",
    artwork: "/blogs/gap-years.webp",
  },
  {
    slug: "iim-final-admission-score-calculation",
    publishedAt: "2026-12-27",
    title: "How Do IIMs Calculate Your Final Admission Score?",
    excerpt: "You have received the interview call. Now comes the calculation that can shape your admission outcome: how an IIM evaluates your complete candidature.",
    description: "Understand how IIMs calculate final admission scores. Compare CAT, PI, WAT, academics, work experience and diversity weightages across leading IIMs.",
    readingMinutes: "9–11",
    journal: "The MBA Journal · IIM Admissions",
    artwork: "/blogs/iim-final-admission-score.webp",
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
  ["review-a-cat-mock", "The second life of a CAT mock", "Two wrong answers can look identical on a scorecard and demand completely different practice.", "2026-11-30", 2],
  ["why-an-mba", "What sits behind ‘Why an MBA?’", "Start with a decision you struggled to make. The rest of the interview answer follows from there.", "2026-11-28", 2],
  ["writing-your-sop", "The small scene that makes an SOP yours", "One carefully observed moment can do more for your statement of purpose than a paragraph of adjectives.", "2026-11-26", 2],
  ["campus-conversations", "Ask about an ordinary Tuesday", "A conversation with a current student can reveal the rhythm of a campus that a prospectus leaves out.", "2026-11-24", 2],
].map(([slug, title, excerpt, publishedAt, readingMinutes]) => ({
  id: slug, slug, title, excerpt, publishedAt, readingMinutes,
  authorName: "PeerSupport Editorial Desk",
  artwork: `/blogs/${slug}.svg`,
}));

const whyMba = {
  id: "why-mba-interview-question",
  slug: "why-mba-interview-question",
  publishedAt: "2026-12-23",
  title: "Why MBA? The question that can make or break your interview.",
  excerpt: "A convincing answer does more than describe a degree. It makes your past, your present and the future you want belong to the same story.",
  authorName: "Peer Support Editorial Desk",
  authorType: "Organization",
  readingMinutes: "9–11",
  journal: "The MBA Interview Journal · GDPI Preparation",
  caption: "The interview is not a performance of certainty. It is a chance to explain the reasoning behind a consequential decision. Illustration for Peer Support.",
  artwork: "/blogs/why-mba-interview-question.jpg",
};

export const featuredBlogs = [journalPosts[0], journalPosts[1], whyMba, ...journalPosts.slice(2)];
export const blogs = [...featuredBlogs, ...companions];

const alternateCatEdition = {
  ...journalPosts[0],
  id: "after-cat-2",
  slug: "after-cat-2",
  publishedAt: "2026-12-20",
  canonicalSlug: afterCat.slug,
  artwork: "/blogs/after-cat-2.webp",
};

export function findLocalBlog(slug) {
  return slug === alternateCatEdition.slug ? alternateCatEdition : blogs.find(blog => blog.slug === slug);
}

export const bookmarkKey = (userId, slug) => `peersupport:blog:${userId}:${slug}`;
