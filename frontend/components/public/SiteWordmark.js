import Link from "next/link";
import brand from "../../app/landingTheme.module.css";

export default function SiteWordmark({ href = "/", onClick, stacked = false }) {
  return (
    <Link href={href} onClick={onClick} className={stacked ? brand.stackedLogo : brand.wordmark}
      aria-label="PeerSupport" data-replay-public-copy="">
      <img src="/brand/peersupport-on-light.svg" width={196} height={193} alt=""
        className={brand.emblem} loading={stacked ? "lazy" : "eager"} />
      {!stacked && <span>PeerSupport</span>}
    </Link>
  );
}
