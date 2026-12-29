import HomeFooter from "../home/HomeFooter";
import PublicMain from "./PublicMain";
import PublicNavbar from "./PublicNavbar";
import brand from "../../app/landingTheme.module.css";
import workspace from "../shared/Workspace.module.css";
import styles from "./Public.module.css";

export default function PublicShell({ children, title, description, wide = false, immersive = false, fullWidth = false }) {
  const measure = wide ? workspace.page : `${workspace.page} ${styles.narrow}`;

  return (
    <div className={`${brand.theme} ${workspace.palette} ${styles.shell}`}>
      {immersive ? <div className="absolute inset-x-0 top-0 z-40"><PublicNavbar /></div> : <PublicNavbar />}
      <PublicMain>
        {(title || description) && (
          <header data-replay-public-copy="" className={styles.intro}>
            <div className={measure}>
              {title && <h1 className={workspace.title}>{title}</h1>}
              {description && <p>{description}</p>}
            </div>
          </header>
        )}
        {immersive || fullWidth ? children : <div className={measure}>{children}</div>}
      </PublicMain>

      <HomeFooter />
    </div>
  );
}
