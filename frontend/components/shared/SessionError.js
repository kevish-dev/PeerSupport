import brand from "../../app/landingTheme.module.css";
import HomepageLink from "./HomepageLink";
import styles from "./Workspace.module.css";

export default function SessionError({ message, onRetry }) {
  return (
    <main className={`${brand.theme} ${styles.palette} grid min-h-screen place-items-center p-4`}>
      <section role="alert" className={`${styles.panel} ${styles.panelPadding} ${styles.stack}`}>
        <h1 className={styles.sectionTitle}>Session unavailable</h1>
        <p className={styles.muted}>{message}</p>
        <div className={styles.actions}>
          <button type="button" className={styles.primary} onClick={onRetry}>Try again</button>
          <HomepageLink className={styles.secondary} />
        </div>
      </section>
    </main>
  );
}
