import Link from "next/link";
import { Bookmark, Clock } from "lucide-react";
import { resolveUploadUrl } from "../../lib/api";
import { resourcePath } from "../../lib/seo";
import workspace from "../../components/shared/Workspace.module.css";
import styles from "./Directory.module.css";

const dateFormat = new Intl.DateTimeFormat("en-IN", {
  day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata",
});

export default function BlogCard({ post, saved, priority = false, heading: Heading = "h2" }) {
  const image = post.artwork || resolveUploadUrl(post.coverImageUrl);

  return (
    <li className={`${workspace.panel} ${styles.resourceCard}`}>
      <Link href={resourcePath(post.slug)} className="flex h-full flex-col">
        {image && <img src={image} loading={priority ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : undefined} decoding="async" alt="" />}
        <div className={styles.copy}>
          <div className={styles.meta}>
            {!!post.readingMinutes && <span className="inline-flex items-center gap-1">
              <Clock size={13} aria-hidden="true" /> {post.readingMinutes} min read
            </span>}
            {post.publishedAt && <time dateTime={post.publishedAt}>{dateFormat.format(new Date(post.publishedAt))}</time>}
            {saved && <Bookmark size={16} fill="currentColor" className="ms-auto" role="img" aria-label="Saved" />}
          </div>
          <Heading className="font-bold">{post.title}</Heading>
        </div>
      </Link>
    </li>
  );
}
