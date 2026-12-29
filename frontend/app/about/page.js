import Link from "next/link";
import { mentorSignup } from "../../components/home/HomeFooter";
import PublicShell from "../../components/public/PublicShell";
import styles from "../../components/public/Public.module.css";
import workspace from "../../components/shared/Workspace.module.css";
import { pageMetadata, SUPPORT_MAILTO } from "../../lib/seo";

const title = "About PeerSupport";
const description = "PeerSupport connects MBA aspirants in India with mentors for one-to-one guidance on CAT preparation, applications, interviews and B-school selection.";
const linkStyle = "font-semibold text-[var(--accent)] hover:underline";

const services = [
  {
    title: "One-to-one CAT mentorship",
    href: "/cat-mentorship",
    question: "I keep running out of time in my mocks. What should I change?",
    detail: "Bring two recent mock results. Compare the questions you attempted, skipped or spent too long on, then choose a strategy to test in your next mock.",
  },
  {
    title: "SOP and resume review",
    href: "/find-mentors?specialization=Resume+Review",
    question: "How do I explain a career switch in my application?",
    detail: "Share your resume and a draft of your statement of purpose (SOP). Ask which examples show why you want an MBA and where a reader might need more context.",
  },
  {
    title: "MBA mock interviews",
    href: "/mba-mock-interviews",
    question: "What if the panel asks about a gap year?",
    detail: "Practise your answer aloud and take follow-up questions. Ask your mentor where you lost the thread, then try the answer again in your own words.",
  },
  {
    title: "College selection and campus life",
    href: "/find-mentors?specialization=College+Selection",
    question: "I have two offers. What should I compare beyond rankings?",
    detail: "Talk to a mentor who knows the programme. Ask how students choose electives, find internships and balance coursework with clubs during a typical week.",
  },
];

export const metadata = pageMetadata({ path: "/about", title, description });

export default function AboutPage() {
  return (
    <PublicShell title={title} description={description}>
      <div data-replay-public-copy="" className={`${styles.editorial} space-y-8 leading-7`}>
        <section>
          <h2 className="text-xl font-bold">Why talk to a peer?</h2>
          <p className="mt-3">
            A B-school brochure can tell you which electives a programme offers. A student who took
            those classes can tell you which projects filled their weekends, what surprised them
            and what they wish they’d asked before accepting their offer.
          </p>
          <p className="mt-3">
            PeerSupport gives you a way to have that conversation even if you don’t know anyone
            at your target school. You can bring one decision to a single session, whether you’re
            fitting CAT preparation around a full-time job or getting ready for your first interview.
          </p>
        </section>

        <section aria-labelledby="services">
          <h2 id="services" className="text-xl font-bold">Our services</h2>
          <ul className="mt-5 grid gap-4 sm:grid-cols-2" data-motion-grid="">
            {services.map(({ title, href, question, detail }) => (
              <li key={href} className={`${workspace.panel} ${workspace.panelPadding}`}>
                <h3><Link href={href} className={linkStyle}>{title}</Link></h3>
                <p className="my-3 text-lg font-bold leading-6">“{question}”</p>
                <p className={workspace.muted}>{detail}</p>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h2 className="text-xl font-bold">Choosing a mentor</h2>
          <p className="mt-3">
            Mentors apply to join PeerSupport and go through verification before their profiles
            appear in the directory. We may review supporting documents or speak with them on a
            verification call.
          </p>
          <p className="mt-3">
            Start with the question you want answered. For campus life, look for someone from
            the school you’re considering. To practise explaining a career change, look for a
            mentor with a similar background who offers mock interviews. Each mentor lists
            their services, session length and price so you can compare before booking.
          </p>
          <div className={`${workspace.actions} mt-5`}>
            <Link className={workspace.primary} href="/find-mentors">Find your mentor</Link>
            <Link className={workspace.secondary} href={mentorSignup}>Become a mentor</Link>
          </div>
        </section>

        <section>
          <h2 className="text-xl font-bold">From booking to feedback</h2>
          <ol className="mt-3 list-decimal space-y-3 pl-5 marker:font-bold marker:text-[var(--accent)]">
            <li>
              <strong>Book a time.</strong> Choose a service, sign in and select an available slot.
              Add the questions you want to discuss and any relevant documents, such as your
              resume, SOP or application form.
            </li>
            <li>
              <strong>Join the conversation.</strong> After checkout, open My Sessions to check your
              booking and join the call. Start with your most important question and leave time
              to agree on one thing to try next.
            </li>
            <li>
              <strong>Put the feedback to work.</strong> Once your mentor shares feedback, you can
              read it in My Sessions or download it as a PDF. Use it to revise a draft, practise
              an interview answer or plan your next week of study.
            </li>
          </ol>
        </section>

        <section>
          <h2 className="text-xl font-bold">Preparing on your own?</h2>
          <p className="mt-3">
            Browse the <Link className={linkStyle} href="/resources">Preparation Hub</Link> for blogs
            on shortlisting, applications and interview preparation. You can also create a
            personalised <Link className={linkStyle} href="/resources#mba-transition-guide" scroll={false}>MBA Transition Guide</Link>{" "}
            and save it as a PDF. Your answers stay in your browser tab.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold">Contact PeerSupport</h2>
          <p className="mt-3">
            For booking or account questions, visit <Link className={linkStyle} href="/faq">Help and FAQs</Link>{" "}
            or <a className={linkStyle} href={SUPPORT_MAILTO}>email PeerSupport</a>.
          </p>
        </section>
      </div>
    </PublicShell>
  );
}
