import Link from "next/link";
import PublicShell from "../../components/public/PublicShell";
import { pageMetadata } from "../../lib/seo";

const title = "About PeerSupport";
const description = "PeerSupport is a mentorship platform for CAT and MBA applicants in India. We help applicants find mentors, book individual sessions and prepare for business-school interviews.";

import styles from "../../components/public/Public.module.css";

export const metadata = pageMetadata({ path: "/about", title, description });

export default function AboutPage() {
  return (
    <PublicShell title={title} description={description}>
      <div data-replay-public-copy="" className={`${styles.editorial} space-y-6 leading-7`}>
        <section>
          <h2 className="text-xl font-bold text-[var(--ink)]">What PeerSupport offers</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5">
            <li><Link className="font-semibold text-[var(--accent)] hover:underline" href="/cat-mentorship">One-to-one CAT mentorship</Link> for planning preparation and reviewing mock performance.</li>
            <li><Link className="font-semibold text-[var(--accent)] hover:underline" href="/mba-mock-interviews">MBA mock interviews</Link> to practise personal interview answers and work through feedback.</li>
            <li><Link className="font-semibold text-[var(--accent)] hover:underline" href="/resources">Preparation resources</Link> you can use alongside mentoring.</li>
          </ul>
        </section>
        <section>
          <h2 className="text-xl font-bold text-[var(--ink)]">How to book</h2>
          <p className="mt-3">Use the <Link className="font-semibold text-[var(--accent)] hover:underline" href="/find-mentors">mentor directory</Link> to compare areas of expertise and prices. Pick a session, sign in and choose a time from that mentor’s available slots.</p>
        </section>
        <section>
          <h2 className="text-xl font-bold text-[var(--ink)]">Contact PeerSupport</h2>
          <p className="mt-3">For help with a booking or a question about the platform, visit <Link className="font-semibold text-[var(--accent)] hover:underline" href="/faq">Help and FAQs</Link>.</p>
        </section>
      </div>
    </PublicShell>
  );
}
