export const blogs = [
  ["after-cat", "CAT is over. But your MBA journey has just begun.", "The exam is behind you. Ahead lies a quieter, more consequential test: understanding your options, preparing to be known, and choosing where you will grow.", "Admissions", 8],
  ["review-a-cat-mock", "The second life of a CAT mock", "Two wrong answers can look identical on a scorecard and demand completely different practice.", "CAT preparation", 2],
  ["why-an-mba", "What sits behind ‘Why an MBA?’", "Start with a decision you struggled to make. The rest of the interview answer follows from there.", "Interviews", 2],
  ["shortlisting-business-schools", "A shortlist you can defend", "How to move from a list of famous names to a handful of schools you would actually attend.", "Admissions", 2],
  ["writing-your-sop", "The small scene that makes an SOP yours", "One carefully observed moment can do more for your statement of purpose than a paragraph of adjectives.", "Applications", 2],
  ["campus-conversations", "Ask about an ordinary Tuesday", "A conversation with a current student can reveal the rhythm of a campus that a prospectus leaves out.", "Campus life", 2],
].map(([slug, title, excerpt, topic, readingMinutes]) => ({
  id: slug, slug, title, excerpt, tags: [topic], readingMinutes,
  authorName: "PeerSupport Editorial Desk",
  publishedAt: slug === "after-cat" ? "2026-12-23" : undefined,
  artwork: `/blogs/${slug}.${slug === "after-cat" ? "jpg" : "svg"}`,
}));

export const bookmarkKey = slug => `peersupport:blog:${slug}`;
