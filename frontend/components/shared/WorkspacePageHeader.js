import styles from "./Workspace.module.css";

export default function WorkspacePageHeader({ title, description, children }) {
  return (
    <header className={styles.header}>
      <div className="min-w-0">
        <h1 className={styles.title}>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {children}
    </header>
  );
}
