import Link from "next/link";
import { JsonLd, breadcrumbJsonLd } from "../../lib/seo";

export default function Breadcrumbs({ items }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-6 text-sm text-[var(--muted)]">
      <JsonLd data={breadcrumbJsonLd(items)} />
      <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {items.map(({ label, path }, index) => (
          <li key={path} className="flex items-center gap-2">
            {index > 0 && <span aria-hidden="true">/</span>}
            {index === items.length - 1
              ? <span aria-current="page" className="font-semibold text-[var(--ink)]">{label}</span>
              : <Link href={path} className="hover:text-[var(--accent)] hover:underline">{label}</Link>}
          </li>
        ))}
      </ol>
    </nav>
  );
}
