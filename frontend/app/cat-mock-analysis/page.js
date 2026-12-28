import GuideArticle from "../../components/public/GuideArticle";
import { Download } from "lucide-react";
import { editorialGuides } from "../../lib/editorialGuides";
import { pageMetadata } from "../../lib/seo";
import workspace from "../../components/shared/Workspace.module.css";
import styles from "../../components/public/Public.module.css";

const guide = editorialGuides.mockAnalysis;
export const metadata = pageMetadata({ ...guide, type: "article", publishedTime: guide.publishedAt });

const example = [
  ["VARC", "A response went beyond what the passage said.", "Underline the sentence that supports the answer before comparing close options."],
  ["DILR", "Seven minutes went into a set before any useful constraint was found.", "Scan the sets first. Move on if you still cannot write a useful table or constraint after your initial attempt."],
  ["QA", "A familiar ratio question was missed after time was spent on a harder one.", "Scan for familiar question types before committing to a long calculation."],
];

export default function CatMockAnalysisPage() {
  return (
    <GuideArticle guide={guide}
      answer="Review a CAT mock in three passes. Find the marks you lost on questions you understood, review the choices that cost you time, and choose one change per section to test in the next mock."
      related={[
        { href: "/resources/review-a-cat-mock", label: "See how to review a correct answer that took too long" },
        { href: "/cat-mentorship", label: "Get feedback on your mocks with a CAT mentor" },
        { href: "/resources/cat-study-plan", label: "Turn your mock review into a weekly CAT study plan" },
      ]}>
      <section>
        <h2 className="text-xl font-bold text-[var(--ink)]">A repeatable CAT mock review</h2>
        <ol className="mt-3 list-decimal space-y-3 pl-5">
          <li><strong>Record what happened.</strong> For each section, write down attempts, correct answers, and the questions or sets that took most of your time.</li>
          <li><strong>Reattempt selected misses.</strong> Start with questions you expected to solve and skipped questions that now look approachable. Try them before reading the solution.</li>
          <li><strong>Choose a fix.</strong> Label each miss as a concept gap, an execution mistake, a poor selection, or a time decision. Pick one rule you can apply in your next mock.</li>
        </ol>
      </section>
      <section>
        <h2 className="text-xl font-bold text-[var(--ink)]">Worked example across VARC, DILR and QA</h2>
        <p className="mt-2">This practice example shows how to turn a mistake into a specific action for the next mock.</p>
        <ul className="mt-4 divide-y divide-[var(--rule)] border border-[var(--rule)]">
          {example.map(([section, observation, action]) => (
            <li key={section} className="grid gap-3 p-4 sm:grid-cols-[4.5rem_minmax(0,1fr)]">
              <h3 className="font-extrabold text-[var(--accent)]">{section}</h3>
              <dl className="grid min-w-0 gap-3 text-sm leading-relaxed sm:grid-cols-2 sm:gap-5">
                <div><dt className="font-bold">What happened</dt><dd className={`${workspace.muted} mt-1`}>{observation}</dd></div>
                <div><dt className="font-bold">What to test next</dt><dd className={`${workspace.muted} mt-1`}>{action}</dd></div>
              </dl>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <div className={styles.related}>
          <h2 className="text-xl font-bold text-[var(--ink)]">CAT mock-analysis worksheet</h2>
          <p className={`${workspace.muted} mt-2 max-w-prose`}>Open the CSV in a spreadsheet. Record the question, time spent, what went wrong, and what you’ll try next. Use it with the mock series you already take.</p>
          <a download href="/worksheets/cat-mock-analysis.csv" className={`${workspace.primary} mt-4`}>
            <Download size={16} className="shrink-0" aria-hidden="true" /> Download worksheet (CSV)
          </a>
        </div>
      </section>
      <section>
        <h2 className="text-xl font-bold text-[var(--ink)]">How do I know whether my change worked?</h2>
        <p className="mt-2">Compare the decision you were trying to improve. If your change was to skip an unproductive DILR set earlier, check how long you stayed on it and what you solved with the time you saved. Keep notes for several mocks so one paper’s difficulty carries less weight.</p>
      </section>
    </GuideArticle>
  );
}
