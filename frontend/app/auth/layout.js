import HomeFooter from "../../components/home/HomeFooter";
import PublicNavbar from "../../components/public/PublicNavbar";
import styles from "../../components/auth/Auth.module.css";
import brand from "../landingTheme.module.css";

export default function AuthLayout({ children }) {
  return (
    <>
      <div className={`${brand.theme} ${styles.page}`}>
        <PublicNavbar />
        {children}
      </div>
      <HomeFooter />
    </>
  );
}
