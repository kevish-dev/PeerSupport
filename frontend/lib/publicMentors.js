// Omit obvious filler from public copy without changing the mentor's saved bio.
export function publicMentorBio(value) {
  const bio = typeof value === "string" ? value.trim() : "";
  if (!bio || /^lorem ipsum\b/i.test(bio)) return undefined;

  const compact = bio.toLowerCase().replace(/[\s\p{P}]+/gu, "");
  if (!compact || /^(?:na|tbd|comingsoon|(?:thisisa)?(?:test(?:ing)?|dummy|sample|placeholder)(?:mentor)?(?:bio|profile|description|text)?\d*)$/.test(compact)) {
    return undefined;
  }

  // Catch repeated keyboard fragments, including an incomplete final repetition.
  const fragment = compact.match(/^(.{1,12})\1{3,}/u)?.[1];
  if (fragment && compact === fragment.repeat(Math.ceil(compact.length / fragment.length)).slice(0, compact.length)) {
    return undefined;
  }
  return bio;
}

export function publicMentor(mentor) {
  return { ...mentor, bio: publicMentorBio(mentor.bio) };
}

export function publicMentorList(data) {
  return data?.mentors ? { ...data, mentors: data.mentors.map(publicMentor) } : data;
}
