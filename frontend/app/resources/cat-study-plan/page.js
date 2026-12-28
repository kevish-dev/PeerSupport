import GuideArticle from "../../../components/public/GuideArticle";
import { editorialGuides } from "../../../lib/editorialGuides";
import { pageMetadata } from "../../../lib/seo";

const guide = editorialGuides.studyPlan;
export const metadata = pageMetadata({ ...guide, type: "article", publishedTime: guide.publishedAt });

const plans = [
  {
    title: "Six hours a week",
    weekday: "Four 45-minute blocks. Give one block each to VARC, DILR and QA. Use the fourth for your weakest section.",
    weekend: "Two 90-minute blocks. Use one for timed practice and the other to review mistakes and reattempt questions. When you start full mocks, reserve an uninterrupted slot and move some weekday practice into review.",
  },
  {
    title: "Ten hours a week",
    weekday: "Five 60-minute blocks. Rotate the sections, repeat your weakest one, and reserve one block for problem selection or timed section practice.",
    weekend: "Two 150-minute blocks. As you move into test practice, use one for a full mock and initial notes and one for reattempts, error analysis and targeted revision.",
  },
];

export default function CatStudyPlanPage() {
  return (
    <GuideArticle guide={guide}
      answer="A workable CAT study plan starts with the hours you can protect each week. Give all three sections a regular slot, leave time to review timed practice, and change the plan when your mock results show a recurring weakness."
      related={[
        { href: "/cat-mock-analysis", label: "Download the CAT mock-analysis worksheet" },
        { href: "/resources/review-a-cat-mock", label: "Choose one change to test in your next CAT mock" },
        { href: "/cat-mentorship", label: "Get one-to-one feedback on your CAT plan" },
      ]}>
      <section>
        <h2 className="text-xl font-bold text-[var(--ink)]">Choose a weekly schedule you can repeat</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {plans.map(({ title, weekday, weekend }) => (
            <section key={title} className="border border-[var(--rule)] p-4">
              <h3 className="font-semibold text-[var(--ink)]">{title}</h3>
              <p className="mt-2"><strong>Weekdays.</strong> {weekday}</p>
              <p className="mt-2"><strong>Weekend.</strong> {weekend}</p>
            </section>
          ))}
        </div>
      </section>
      <section>
        <h2 className="text-xl font-bold text-[var(--ink)]">How to change the plan as you improve</h2>
        <ol className="mt-3 list-decimal space-y-3 pl-5">
          <li><strong>Get a baseline.</strong> Use a timed sectional or mock to see which errors come from weak concepts and which appear only under time pressure.</li>
          <li><strong>Build the foundations.</strong> In VARC, explain why the chosen answer follows from the passage. In DILR, practise setting up different kinds of sets. In QA, finish one weak topic with mixed questions before moving on.</li>
          <li><strong>Add timing.</strong> Alternate focused revision with timed sectionals or full mocks. Compare question selection, attempts and accuracy during your review.</li>
          <li><strong>Rehearse the exam.</strong> Use the exam’s current instructions when planning a full simulation. Record how you recover when a passage, set, or question costs more time than expected.</li>
        </ol>
      </section>
      <section>
        <h2 className="text-xl font-bold text-[var(--ink)]">What should I do if work disrupts a week?</h2>
        <p className="mt-2">Keep one short block for the weakest section and one longer block to review recent timed practice. Move the missed topic to the next week if it still matters. Use the first block back to identify what you remember before restarting a chapter.</p>
        <p className="mt-3">Check the latest exam instructions and dates on the <a className="font-semibold text-[var(--accent)] hover:underline" href="https://iimcat.ac.in/">official CAT website</a>.</p>
      </section>
    </GuideArticle>
  );
}
