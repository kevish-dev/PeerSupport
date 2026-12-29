import Link from "next/link";
import Breadcrumbs from "../../../components/public/Breadcrumbs";
import PublicShell from "../../../components/public/PublicShell";
import { interviewGuide } from "../../../lib/publicContent";
import { editorialGuides } from "../../../lib/editorialGuides";
import { absoluteUrl, JsonLd, ORGANIZATION_ID, pageMetadata } from "../../../lib/seo";

const path = "/resources/iim-interview-preparation";
const { updatedAt } = editorialGuides.interviewPreparation;
const { title, excerpt, publishedAt } = interviewGuide;
import workspace from "../../../components/shared/Workspace.module.css";
import styles from "../../../components/public/Public.module.css";

export const metadata = pageMetadata({ path, title, description: excerpt, type: "article", publishedTime: publishedAt, modifiedTime: updatedAt });

const preparation = [
  ["Day 1", "Read each school’s shortlist instructions", "Write down the format, required documents and any deadline in your invitation. Use the school’s current admissions page and your invitation to confirm whether there is a writing or group exercise."],
  ["Day 2", "Build your profile sheet", "List the experiences you put in your application. For each one, write one decision you owned, one piece of evidence and one thing you would do differently. Prepare to explain any academic gap or job change in your own words."],
  ["Day 3", "Practise your MBA and school answers", "Explain the problem you want to solve in your next role and the skills you are missing. Connect each school to a specific reason you can substantiate from its programme information."],
  ["Day 4", "Review the basics of your academic or work area", "Pick three ideas from a recent project or core subject. Explain each to someone unfamiliar with the topic, then ask them to interrupt and test your assumptions."],
  ["Day 5", "Practise discussing current affairs", "Pick one issue relevant to your sector or a school you are applying to. Separate facts you can verify from your opinion, and explain what evidence would change your view."],
  ["Day 6", "Run a timed mock interview", "Ask your interviewer to challenge one claim, change the subject once and leave time for feedback. Score yourself with the rubric below before reading their notes."],
  ["Day 7", "Repeat the two weakest answers", "Use the feedback to rehearse the same answer with a different follow-up question. Finish by checking your documents and joining instructions."],
];

const questions = [
  "Walk us through a decision you made on a recent work or college project. What was the alternative?",
  "Why do you want an MBA now? What would you do if you did not pursue one this year?",
  "What’s one reason this programme suits you given the other schools you have applied to?",
  "Which result in your application can you explain with numbers? How did you measure it?",
  "Describe a recent change in an industry you follow. Who benefits and who bears the cost?",
];

export default function IimInterviewGuide() {
  return (
    <PublicShell>
      <Breadcrumbs items={[
        { label: "Home", path: "/" },
        { label: "Resources", path: "/resources" },
        { label: title, path },
      ]} />
      <JsonLd data={{
        "@context": "https://schema.org",
        "@type": "Article",
        headline: title,
        description: excerpt,
        datePublished: publishedAt,
        dateModified: updatedAt,
        author: { "@id": ORGANIZATION_ID, "@type": "Organization", name: "PeerSupport", url: absoluteUrl("/about") },
        publisher: { "@id": ORGANIZATION_ID },
        mainEntityOfPage: absoluteUrl(path),
        inLanguage: "en-IN",
      }} />
      <article className="space-y-8 leading-7 text-[var(--ink)]">
        <header className={`${styles.editorialHeader} ${workspace.stack}`}>
          <h1 className={workspace.title}>{title}</h1>
          <p>Prepare for an IIM personal interview by reviewing the evidence behind your application, practising why you want an MBA, and taking a timed mock that includes follow-up questions. Check the admissions instructions for each school before you rehearse the format.</p>
          <p className="text-sm text-[var(--muted)]">By <Link href="/about" className="font-semibold text-[var(--accent)] hover:underline">PeerSupport</Link> · <time dateTime={publishedAt}>7 December 2026</time></p>
        </header>
        <section>
          <h2 className="text-xl font-bold text-[var(--ink)]">Seven-day preparation plan</h2>
          <ol className="mt-3 divide-y divide-[var(--rule)]">
            {preparation.map(([day, heading, details]) => (
              <li key={day} className="py-3">
                <h3 className="font-semibold text-[var(--ink)]">{day} · {heading}</h3>
                <p>{details}</p>
              </li>
            ))}
          </ol>
        </section>
        <section>
          <h2 className="text-xl font-bold text-[var(--ink)]">Practice questions for an IIM personal interview</h2>
          <p className="mt-3">Use these examples to practise answering with evidence and handling a follow-up. Write prompts on a page and have a friend pick them in a different order each time.</p>
          <ul className="mt-3 list-disc space-y-2 pl-5">
            {questions.map((question) => <li key={question}>{question}</li>)}
          </ul>
        </section>
        <section>
          <h2 className="text-xl font-bold text-[var(--ink)]">A simple mock interview rubric</h2>
          <p className="mt-3">Give each answer a score from one to three on the dimensions below. Rewrite the lowest-scoring answer and have someone ask a new follow-up before you score it again. This rubric is a PeerSupport practice exercise.</p>
          <a href="/worksheets/iim-mock-interview.csv" download className="mt-3 inline-block font-semibold text-[var(--accent)] hover:underline">Download the IIM mock interview worksheet (CSV)</a>
          <div className="mt-4 overflow-x-auto border border-[var(--rule)]" tabIndex={0} aria-label="Mock interview scoring rubric">
            <table className="w-full min-w-[38rem] text-left text-sm">
              <thead className="bg-[var(--tint)] font-semibold text-[var(--ink)]">
                <tr>{["Dimension", "1 · Needs work", "2 · Developing", "3 · Ready for follow-up"].map((label) => <th key={label} scope="col" className="p-3">{label}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-[var(--rule)]">
                {[
                  ["Relevance", "Main point is unclear.", "Gets to the answer after a long setup.", "Answers the question upfront."],
                  ["Evidence", "Makes a broad claim.", "Gives an example with an unclear role.", "Owns a decision and explains the result."],
                  ["Follow-up", "Repeats the first answer.", "Adds detail when prompted.", "Explains a trade-off or uncertainty clearly."],
                ].map(([dimension, ...scores]) => (
                  <tr key={dimension}>
                    <th scope="row" className="p-3 font-semibold text-[var(--ink)]">{dimension}</th>
                    {scores.map((score) => <td key={score} className="p-3">{score}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <section>
          <h2 className="text-xl font-bold text-[var(--ink)]">Official admissions sources</h2>
          <p className="mt-3">You can <Link href="/resources/iim-final-admission-score-calculation#compare-iims" scroll={false} className="font-semibold text-[var(--accent)] underline underline-offset-4">compare interview weights across five IIMs</Link>. Check the latest policy for your programme and admissions cycle to confirm the dates, requirements and scoring rules.</p>
          <ul className="mt-3 list-disc space-y-2 pl-5">
            <li><a className="font-semibold text-[var(--accent)] hover:underline" href="https://iima.ac.in/academics/mba/admissions">IIM Ahmedabad MBA admissions</a></li>
            <li><a className="font-semibold text-[var(--accent)] hover:underline" href="https://www.iimb.ac.in/admissions/pgp-admissions">IIM Bangalore PGP admissions</a></li>
            <li><a className="font-semibold text-[var(--accent)] hover:underline" href="https://www.iimcal.ac.in/programs/pgp/admission/admission-policy/admission-procedure-for-domestic-candidates">IIM Calcutta admissions policy for domestic applicants</a></li>
          </ul>
        </section>
        <aside className="bg-[var(--tint)] p-5">
          <Link href="/mba-mock-interviews" className="font-semibold text-[var(--ink)] hover:underline">Explore MBA mock interview sessions</Link>
          <p className="mt-1 text-sm text-[var(--ink)]">Bring your profile sheet and the two questions you most want feedback on.</p>
          <Link href="/resources/mba-interview-questions" className="mt-3 inline-block font-semibold text-[var(--ink)] hover:underline">Practise more MBA interview prompts and follow-ups</Link>
        </aside>
      </article>
    </PublicShell>
  );
}
