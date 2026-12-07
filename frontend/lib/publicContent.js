import { cache } from "react";
import { API_BASE_URL } from "./api";

export const getPublicContent = cache(async (path, fresh = false) => {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...(fresh ? { cache: "no-store" } : { next: { revalidate: 300 } }),
    signal: AbortSignal.timeout(4000),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Public content API returned ${response.status} for ${path}`);
  return (await response.json())?.data ?? null;
});

export async function readPublicIndex(path, fresh = false) {
  try {
    return await getPublicContent(path, fresh);
  } catch (error) {
    console.warn(error.message);
    return null;
  }
}

export const interviewGuide = {
  id: "iim-interview-preparation",
  slug: "iim-interview-preparation",
  title: "How to Prepare for an IIM Interview After CAT",
  excerpt: "A seven-day preparation plan with practice questions, a mock interview rubric and links to official admissions policies.",
  tags: ["MBA Interviews"],
  readingMinutes: 6,
  publishedAt: "2026-12-07",
};
