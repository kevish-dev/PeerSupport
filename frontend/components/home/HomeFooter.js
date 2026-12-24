import Link from "next/link";
import brand from "../../app/landingTheme.module.css";
import SiteWordmark from "../public/SiteWordmark";
import { SUPPORT_MAILTO } from "../../lib/seo";
import styles from "./HomeFooter.module.css";

const policies = [
  { href: "/privacy-policy", label: "Privacy" },
  { href: "/terms-of-service", label: "Terms" },
  { href: "/refund-policy", label: "Refunds" },
  { href: "/cookie-policy#replay-preference", label: "Cookies" },
];

export const mentorSignup = "/auth?mode=register&role=MENTOR";

export default function HomeFooter() {
  return (
    <footer id="footer" className={`${brand.theme} ${styles.footer}`} data-replay-public-copy="">
      <div className={styles.content}>
        <div className={styles.brand}>
          <SiteWordmark />
          <small className={styles.copyright}>© {new Date().getFullYear()} PeerSupport</small>
          <p>One-to-one guidance for CAT preparation, MBA admissions, and choosing a B-school.</p>
        </div>

        <nav className={styles.directory} aria-label="Footer navigation">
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
          <div>
            <h2>Policies</h2>
            <ul>
              {policies.map(({ href, label }) => <li key={href}><Link href={href}>{label}</Link></li>)}
            </ul>
          </div>
        </nav>
      </div>
    </footer>
  );
}
