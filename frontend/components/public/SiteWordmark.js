import Link from "next/link";
import brand from "../../app/landingTheme.module.css";

export default function SiteWordmark({ href = "/", onClick, stacked = false }) {
  return (
    <Link href={href} onClick={onClick} className={stacked ? brand.stackedLogo : brand.wordmark}
      aria-label="PeerSupport" data-replay-public-copy="">
      {stacked ? (
        <img src="/brand/primary.webp" width={480} height={504} alt="" loading="lazy" />
      ) : (
        <>
          <img src="/brand/emblem.webp" width={196} height={193} alt="" className={brand.emblem} />
          <img src="/brand/wordmark.webp" width={630} height={105} alt="" className={brand.lettering} data-brand-name="" />
        </>
      )}
    </Link>
  );
}
