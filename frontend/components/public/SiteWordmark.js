import Link from "next/link";
import brand from "../../app/landingTheme.module.css";

export default function SiteWordmark({ href = "/", onClick }) {
  return (
    <Link href={href} onClick={onClick} className={brand.wordmark} data-replay-public-copy="">
      <span className={brand.brandMark} aria-hidden="true">PS</span>
      <span data-brand-name="">PeerSupport</span>
    </Link>
  );
}
