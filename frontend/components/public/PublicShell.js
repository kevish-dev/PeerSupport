import Link from "next/link";
import PublicNavbar from "./PublicNavbar";
import brand from "../../app/landingTheme.module.css";
import workspace from "../shared/Workspace.module.css";
import styles from "./Public.module.css";

const FOOTER_LINKS = [
  { href: "/find-mentors", label: "Find Mentors" },
  { href: "/cat-mentorship", label: "CAT Mentorship" },
  { href: "/mba-mock-interviews", label: "Mock Interviews" },
  { href: "/resources", label: "Resources" },
  { href: "/faq", label: "Help" },
  { href: "/about", label: "About" },
];

export default function PublicShell({ children, title, description, wide = false }) {
  const measure = wide ? workspace.page : `${workspace.page} ${styles.narrow}`;

  return (
    <div className={`${brand.theme} ${workspace.palette} ${styles.shell}`}>
      <PublicNavbar />
      <main>
        {(title || description) && (
          <header data-replay-public-copy="" className={styles.intro}>
            <div className={measure}>
              {title && <h1 className={workspace.title}>{title}</h1>}
              {description && <p>{description}</p>}
            </div>
          </header>
        )}
        <div className={measure}>{children}</div>
      </main>

      <footer data-replay-public-copy="" className={styles.footer}>
        <div className={workspace.page}>
          <span>© {new Date().getFullYear()} PeerSupport. All rights reserved.</span>
          <nav aria-label="Footer">
            {FOOTER_LINKS.map(({ href, label }) => <Link key={href} href={href}>{label}</Link>)}
          </nav>
        </div>
      </footer>
    </div>
  );
}
