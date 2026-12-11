import Link from "next/link";
import PublicShell from "../components/public/PublicShell";
import workspace from "../components/shared/Workspace.module.css";

export default function NotFoundPage() {
  return (
    <PublicShell>
      <section className={`${workspace.panel} ${workspace.panelPadding} ${workspace.stack}`}>
        <h1 className={workspace.title}>Page not found</h1>
        <p className={workspace.muted}>This link may have changed or the page may no longer be available.</p>
        <div className={workspace.actions}>
          <Link href="/" className={workspace.primary}>Go to homepage</Link>
          <Link href="/find-mentors" className={workspace.secondary}>Find a mentor</Link>
        </div>
      </section>
    </PublicShell>
  );
}
