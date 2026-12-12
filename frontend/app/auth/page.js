import { Suspense } from "react";
import AuthPanel from "../../components/auth/AuthPanel";
import styles from "../../components/auth/Auth.module.css";

export const metadata = {
  title: "Sign in",
  robots: { index: false, follow: false },
  description: "Sign in to PeerSupport or create your account.",
};

const portraitColumns = [
  ["ananya", "arjun"],
  ["rohan", "meera"],
];

export default function AuthPage({ searchParams }) {
  const mode = searchParams?.mode === "register" ? "register" : "login";
  const initialRole = searchParams?.role === "MENTOR" ? "MENTOR" : "MENTEE";

  return (
    <main className={styles.layout}>
      <Suspense fallback={<p role="status">Loading…</p>}>
        <AuthPanel initialMode={mode} initialRole={initialRole} redirectTo="/onboarding" guestOnly />
      </Suspense>
      <div className={styles.portraitRail}>
        <label className={styles.motionControl}>
          <input type="checkbox" />
          Pause portrait motion
        </label>
        <div className={styles.montage} aria-hidden="true">
          {portraitColumns.map((portraits) => (
            <div className={styles.portraitColumn} key={portraits[0]}>
              <div className={styles.portraitTrack}>
                {[0, 1].map((copy) => (
                  <div className={styles.portraitGroup} key={copy}>
                    {portraits.map((portrait) => (
                      <img key={portrait} src={`/mentor-samples/${portrait}.webp`}
                        alt="" width={640} height={480} loading="lazy" decoding="async" />
                    ))}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
