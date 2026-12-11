import Link from "next/link";
import { ArrowUp } from "lucide-react";
import SiteWordmark from "../public/SiteWordmark";
import { SUPPORT_MAILTO } from "../../lib/seo";
import styles from "./HomeFooter.module.css";

const policies = [
  { href: "/privacy-policy", label: "Privacy" },
  { href: "/terms-of-service", label: "Terms" },
  { href: "/refund-policy", label: "Refunds" },
  { href: "/cookie-policy", label: "Cookies" },
];

export default function HomeFooter({ mentorSignup }) {
  return (
    <footer id="footer" className={styles.footer} data-replay-public-copy="">
      <div className={styles.content}>
        <div className={styles.brand}>
          <SiteWordmark />
          <p>One-to-one guidance for CAT preparation, MBA admissions, and choosing a B-school.</p>
        </div>

        <nav id="services" className={styles.directory} aria-label="Footer navigation">
          <div>
            <h2>Mentorship</h2>
            <ul>
              <li><Link href="/find-mentors">Find a mentor</Link></li>
              <li><Link href="/cat-mentorship">CAT mentorship</Link></li>
              <li><Link href="/mba-mock-interviews">Mock interviews</Link></li>
              <li><Link href={mentorSignup}>Become a mentor</Link></li>
            </ul>
          </div>
          <div>
            <h2>Resources</h2>
            <ul>
              <li><Link href="/resources">MBA resources</Link></li>
              <li><Link href="/cat-mock-analysis">CAT mock analysis</Link></li>
              <li><Link href="/student-stories">Student stories</Link></li>
            </ul>
          </div>
          <div>
            <h2>Support</h2>
            <ul>
              <li><Link href="/faq">Help and FAQs</Link></li>
              <li><a href={SUPPORT_MAILTO}>Email support</a></li>
              <li><Link href="/about">About PeerSupport</Link></li>
            </ul>
          </div>
        </nav>
      </div>

      <div className={styles.bottom}>
        <small>© {new Date().getFullYear()} PeerSupport</small>
        <nav aria-label="Policies">
          <ul>
            {policies.map(({ href, label }) => <li key={href}><Link href={href}>{label}</Link></li>)}
          </ul>
        </nav>
        <a href="#top" className={styles.backToTop}>Back to top <ArrowUp size={15} aria-hidden="true" /></a>
      </div>
    </footer>
  );
}
