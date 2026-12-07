import GuideArticle from "../../../components/public/GuideArticle";
import { catSections, catCutoffPolicies } from "../../../lib/catPercentileCutoffs.mjs";
import { editorialGuides } from "../../../lib/editorialGuides";
import { pageMetadata } from "../../../lib/seo";
import PercentileForm from "./PercentileForm";

const guide = editorialGuides.percentileChecker;
export const metadata = pageMetadata({ ...guide, type: "article", publishedTime: guide.publishedAt });

export default function CatPercentileCheckerPage() {
  return (
    <GuideArticle guide={guide}
      answer="The published CAT 2026 percentile floors for the 2027–29 MBA intake are 85 overall at IIM Calcutta (Open) and 90 overall at IIM Lucknow (General). You also need to meet each school’s sectional cutoffs. Compare all four percentiles below."
      related={[
        { href: editorialGuides.profileChecklist.path, label: "Review your academic and work experience profile" },
        { href: editorialGuides.interviewPreparation.path, label: "Start the seven-day IIM interview preparation plan" },
        { href: "/cat-mentorship", label: "Explore one-to-one CAT mentorship" },
      ]}>
      <section aria-labelledby="check-percentiles">
        <h2 id="check-percentiles" className="text-xl font-bold text-gray-900">Compare CAT percentiles</h2>
        <p className="mt-2">Enter percentiles from your scorecard. VARC is Verbal Ability and Reading Comprehension, DILR is Data Interpretation and Logical Reasoning, and QA is Quantitative Ability.</p>
        <PercentileForm />
      </section>
      <section>
        <h2 className="text-xl font-bold text-gray-900">Published CAT 2026 percentile cutoffs</h2>
        <div className="mt-4 overflow-x-auto rounded-lg border border-gray-200">
          <table className="w-full min-w-[32rem] text-left text-sm">
            <caption className="p-3 text-left text-gray-700">MBA intake 2027–29, first-stage percentile minimums</caption>
            <thead className="bg-gray-50 text-gray-900">
              <tr>
                <th scope="col" className="p-3">Programme and policy</th>
                <th scope="col" className="p-3">Category</th>
                {catSections.map(({ key, label }) => <th key={key} scope="col" className="p-3">{label}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {catCutoffPolicies.map(({ school, programme, category, source, minimums }) => (
                <tr key={school}>
                  <th scope="row" className="p-3"><a href={source} className="text-indigo-700 hover:underline">{school} {programme}</a></th>
                  <td className="p-3">{category}</td>
                  {catSections.map(({ key }) => <td key={key} className="p-3">{minimums[key]}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3">The comparison covers only the percentile floors. Shortlisting also depends on the school’s eligibility rules and selection formula. IIM Calcutta additionally requires non-negative raw scores in each section. Use the linked policies for the full requirements, other categories and programme-specific cutoffs.</p>
      </section>
      <section>
        <h2 className="text-xl font-bold text-gray-900">Why can an overall percentile above 90 still miss a cutoff?</h2>
        <p className="mt-2">A scorecard showing 92 overall and 83 in DILR is below IIM Lucknow’s published DILR floor of 85. Check each section separately before comparing shortlist criteria.</p>
      </section>
    </GuideArticle>
  );
}
