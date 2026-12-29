import GuideArticle from "../../../components/public/GuideArticle";
import { editorialGuides } from "../../../lib/editorialGuides";
import { pageMetadata } from "../../../lib/seo";

const guide = editorialGuides.interviewQuestions;
export const metadata = pageMetadata({ ...guide, type: "article", publishedTime: guide.publishedAt });

const prompts = [
  {
    question: "Tell me about yourself.",
    prepare: "Choose two details that explain what you do now and what you want to learn next. Make at least one of them a concrete decision or experience.",
    followUp: "You said that project changed your career interests. Which part of the work made you reconsider?",
  },
  {
    question: "Why do you want an MBA now?",
    prepare: "Name a role or problem that interests you, a skill gap you’ve seen firsthand, and what you want to learn from the programme.",
    followUp: "What would you do to build that skill if you didn’t pursue an MBA this year?",
  },
  {
    question: "What did you contribute to a recent project?",
    prepare: "Describe your role, a decision you owned, and the result you can defend. Bring a measure you understand and be ready to explain its limits.",
    followUp: "How did you know the result came from your decision?",
  },
  {
    question: "Explain a concept from your undergraduate subject.",
    prepare: "Pick a concept you actually used. Start with a plain-language explanation and connect it to an example from your studies or work.",
    followUp: "When would this approach give the wrong answer?",
  },
  {
    question: "Why have you applied to this school?",
    prepare: "Find a specific part of the programme from the school’s official pages and relate it to what you want to practise or study.",
    followUp: "Which part of the programme would still matter to you if your career goal changed?",
  },
];

export default function MbaInterviewQuestionsPage() {
  return (
    <GuideArticle guide={guide}
      answer="Prepare five areas for an MBA personal interview. Cover your background, why you want an MBA, a project you can explain in detail, a concept from your degree, and why the programme fits your goals."
      related={[
        { href: "/resources/why-mba-interview-question#profiles", label: "See how a “Why MBA?” answer changes with your experience" },
        { href: "/resources/engineer-vs-non-engineer-iim-interview#questions", label: "Practise interview questions for engineers and non-engineers" },
        { href: "/resources/iim-interview-preparation", label: "Use the seven-day IIM interview preparation plan" },
        { href: "/mba-mock-interviews", label: "Practise follow-ups with an MBA interview mentor" },
      ]}>
      <section>
        <h2 className="text-xl font-bold text-[var(--ink)]">Practice prompts and follow-up questions</h2>
        <p className="mt-2">These are PeerSupport practice prompts. Use your own evidence and have a partner ask the follow-ups in an unexpected order.</p>
        <div className="mt-5 space-y-4">
          {prompts.map(({ question, prepare, followUp }) => (
            <section key={question} className="border border-[var(--rule)] p-4">
              <h3 className="font-semibold text-[var(--ink)]">{question}</h3>
              <p className="mt-2">{prepare}</p>
              <p className="mt-2"><strong>Try this follow-up.</strong> {followUp}</p>
            </section>
          ))}
        </div>
      </section>
      <section>
        <h2 className="text-xl font-bold text-[var(--ink)]">How should freshers and working applicants practise?</h2>
        <p className="mt-2">Freshers can work from a course project, internship, volunteer responsibility or academic choice. Working applicants can pick a decision they owned, a collaboration problem or a result they can explain. Both should be ready to say what they personally did and what they learnt.</p>
      </section>
      <section>
        <h2 className="text-xl font-bold text-[var(--ink)]">How to review a practice answer</h2>
        <p className="mt-2">Say the main point in your first sentence. Use one specific example, describe your role, and check whether you can explain a trade-off when asked. If you’re unsure about a fact, make clear which part you can explain and which part you’d need to check.</p>
      </section>
    </GuideArticle>
  );
}
