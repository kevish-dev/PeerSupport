import Link from "next/link";
import PublicShell from "../../components/public/PublicShell";
import styles from "../../components/public/Public.module.css";
import workspace from "../../components/shared/Workspace.module.css";
import { readPublicIndex } from "../../lib/publicContent";
import { pageMetadata, resourcePath } from "../../lib/seo";

const title = "Notice Board";
const description = "Read the latest news and announcements from PeerSupport.";

export const metadata = pageMetadata({ path: "/notice-board", title, description });
export const revalidate = 300;

export default async function NoticeBoardPage() {
  const news = await readPublicIndex("/content/posts?tag=News&limit=24");
  const posts = news?.posts ?? [];

  return (
    <PublicShell title={title} description={description}>
      {posts.length > 0 ? (
        <ul className={styles.cards} aria-label="News" data-motion-grid="">
          {posts.map(({ id, slug, title: postTitle, excerpt }) => (
            <li key={id} className={`${workspace.panel} ${workspace.panelPadding}`}>
              <h2>
                <Link href={resourcePath(slug)} className="font-semibold text-[var(--accent)] hover:underline">
                  {postTitle}
                </Link>
              </h2>
              {excerpt && <p className="mt-2 text-sm leading-6 text-[var(--ink)]">{excerpt}</p>}
            </li>
          ))}
        </ul>
      ) : (
        <p className={`${workspace.panel} ${workspace.panelPadding}`}>
          {news ? "There are no announcements yet." : "Announcements are temporarily unavailable."}
        </p>
      )}
    </PublicShell>
  );
}
