import PublicNavbar from "../../components/public/PublicNavbar";
import styles from "../../components/onboarding/Onboarding.module.css";

export default function OnboardingLayout({ children }) {
  return <div className={styles.setup}><PublicNavbar />{children}</div>;
}
