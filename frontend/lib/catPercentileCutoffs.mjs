export const catSections = [
  { key: "overall", label: "Overall" },
  { key: "varc", label: "VARC" },
  { key: "dilr", label: "DILR" },
  { key: "qa", label: "QA" },
];

export const catCutoffPolicies = [
  {
    school: "IIM Calcutta",
    programme: "MBA",
    category: "Open",
    source: "https://www.iimcal.ac.in/programs/pgp/admission/admission-policy/admission-procedure-for-domestic-candidates",
    minimums: { overall: 85, varc: 80, dilr: 80, qa: 75 },
  },
  {
    school: "IIM Lucknow",
    programme: "MBA",
    category: "General",
    source: "https://www.iiml.ac.in/sites/default/files/upload/news/573921088IIML%20Admission%20Policy%20Batch%202027-2029.pdf#page=1",
    minimums: { overall: 90, varc: 85, dilr: 85, qa: 85 },
  },
];

export function compareCatPercentiles(scores) {
  const percentiles = catSections.map(({ key }) => {
    const score = scores[key];
    return typeof score === "string" && score.trim() ? Number(score) : NaN;
  });
  if (percentiles.some((value) => !Number.isFinite(value) || value < 0 || value > 100)) return null;

  return catCutoffPolicies.map(({ school, minimums }) => ({
    school,
    belowMinimum: catSections.filter(({ key }, index) => percentiles[index] < minimums[key])
      .map(({ key, label }) => ({ label, minimum: minimums[key] })),
  }));
}
