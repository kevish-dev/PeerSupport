import GuideArticle from "../../../components/public/GuideArticle";
import { editorialGuides } from "../../../lib/editorialGuides";
import { pageMetadata } from "../../../lib/seo";

const guide = editorialGuides.gdpiWat;
export const metadata = pageMetadata({ ...guide, type: "article", publishedTime: guide.publishedAt });

const exercises = [
  ["Group discussion (GD)", "Practise with three or four people. State one position, ask a question about a trade-off, and build on a point someone else made. Before time runs out, sum up the points the group agreed on and the question it left open."],
  ["Personal interview (PI)", "Give a short position and the evidence behind it. Ask a practice partner to question the source, then change one assumption. Explain how the new information affects your answer."],
  ["Writing ability test (WAT)", "Try 15 minutes for practice. Spend three minutes outlining, ten minutes drafting and two minutes revising. Make one clear argument, address its strongest objection and finish with a decision or condition."],
];

export default function GdpiWatPreparationPage() {
  return (
    <GuideArticle guide={guide}
      answer="Prepare for GD, PI and WAT by turning one current issue into a group discussion, a spoken answer and a short essay. Review subjects you can connect to your degree or work, and confirm the actual assessment format and time limit in your invitation."
      related={[
        { href: "/resources/gap-years-academics-work-experience#work", label: "Explain what you contributed at work in a personal interview" },
        { href: editorialGuides.interviewPreparation.path, label: "Use the IIM interview plan and mock interview worksheet" },
        { href: editorialGuides.interviewQuestions.path, label: "Practise personal interview questions and follow-ups" },
        { href: "/mba-mock-interviews", label: "Explore MBA mock interview sessions" },
      ]}>
      <section>
        <h2 className="text-xl font-bold text-[var(--ink)]">Build a current affairs briefing</h2>
        <p className="mt-2">Choose an issue relevant to your interests, such as urban transport, digital payments or AI at work. Read a dated primary source and a separate analysis. Write down what changed, who gains, who bears the cost, what remains uncertain and what evidence would change your view.</p>
        <p className="mt-2">For an exercise on digital payments, ask whether a small merchant should encourage digital transactions. Compare settlement time, records, customer convenience and options during a network outage. Look up the relevant data before quoting a figure.</p>
        <ul className="mt-3 list-disc space-y-1 pl-5">
          <li><a href="https://www.rbi.org.in/" className="font-semibold text-[var(--accent)] hover:underline">Reserve Bank of India publications and data</a></li>
          <li><a href="https://www.mospi.gov.in/" className="font-semibold text-[var(--accent)] hover:underline">Ministry of Statistics and Programme Implementation releases</a></li>
        </ul>
      </section>
      <section>
        <h2 className="text-xl font-bold text-[var(--ink)]">Practise the same issue in three formats</h2>
        <ul className="mt-3 divide-y divide-[var(--rule)]">
          {exercises.map(([name, instructions]) => (
            <li key={name} className="py-3">
              <h3 className="font-semibold text-[var(--ink)]">{name}</h3>
              <p>{instructions}</p>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h2 className="text-xl font-bold text-[var(--ink)]">Prepare for questions from your domain</h2>
        <p className="mt-2">Choose three concepts listed in your coursework or used at work. Define each in plain language, give an example, then explain where it breaks down.</p>
        <ul className="mt-3 list-disc space-y-2 pl-5">
          <li><strong>Finance or commerce.</strong> How can a profitable business run out of cash? Walk through inventory and delayed customer payments.</li>
          <li><strong>Engineering or analytics.</strong> How would you tell whether a process change reduced waiting times? Explain what you would measure and what might confound the result.</li>
          <li><strong>Marketing or sales.</strong> How would you find out why repeat purchases fell? Compare customer cohorts before proposing a change.</li>
        </ul>
      </section>
    </GuideArticle>
  );
}
