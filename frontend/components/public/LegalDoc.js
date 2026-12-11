import workspace from "../shared/Workspace.module.css";
import styles from "./Public.module.css";

export function LegalSection({ title, children, first = false }) {
  return (
    <section data-replay-public-copy="" className={styles.legalSection} data-first={first || undefined}>
      {title && (
        <h2 className={workspace.sectionTitle}>{title}</h2>
      )}
      <div className={`mt-2 space-y-3 ${workspace.muted}`}>
        {children}
      </div>
    </section>
  );
}

export function LegalList({ items }) {
  return (
    <ul className="list-disc space-y-2 pl-5">
      {items.map((item, idx) => (
        <li key={idx}>{item}</li>
      ))}
    </ul>
  );
}

export function LastUpdated({ date }) {
  return (
    <p className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
      Last updated: {date}
    </p>
  );
}
