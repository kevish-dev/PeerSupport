export const blogs = [
  ["after-cat", "CAT is over. But your MBA journey has just begun.", "The exam is behind you. Ahead lies a quieter, more consequential test: understanding your options, preparing to be known, and choosing where you will grow.", "Admissions", "8–9", "The Post-CAT Journal · CAT 2026–27", "An open passage is not a promise of an easy road. It is an invitation to take the next step with intention. Illustration for Peer Support."],
  ["shortlisting-business-schools", "IIM shortlisting. Your CAT score is not the whole story.", "The result is approaching. Before you judge your chances through a single percentile, understand how IIMs evaluate the candidate behind it.", "Admissions", "9–11", "The MBA Journal · CAT 2026–27", "The conversation after CAT changes: from predicting a percentile to understanding the complete application. Illustration for Peer Support."],
  ["review-a-cat-mock", "The second life of a CAT mock", "Two wrong answers can look identical on a scorecard and demand completely different practice.", "CAT preparation", 2],
  ["why-an-mba", "What sits behind ‘Why an MBA?’", "Start with a decision you struggled to make. The rest of the interview answer follows from there.", "Interviews", 2],
  ["writing-your-sop", "The small scene that makes an SOP yours", "One carefully observed moment can do more for your statement of purpose than a paragraph of adjectives.", "Applications", 2],
  ["campus-conversations", "Ask about an ordinary Tuesday", "A conversation with a current student can reveal the rhythm of a campus that a prospectus leaves out.", "Campus life", 2],
].map(([slug, title, excerpt, topic, readingMinutes, journal, caption]) => ({
  id: slug, slug, title, excerpt, tags: [topic], readingMinutes, journal, caption,
  authorName: journal ? "Peer Support Editorial Desk" : "PeerSupport Editorial Desk",
  publishedAt: journal ? "2026-12-23" : undefined,
  artwork: slug === "shortlisting-business-schools" ? "/blogs/iim-shortlisting.webp"
    : `/blogs/${slug}.${slug === "after-cat" ? "jpg" : "svg"}`,
}));

export const bookmarkKey = slug => `peersupport:blog:${slug}`;
