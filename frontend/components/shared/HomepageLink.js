import Link from "next/link";
import { Globe } from "lucide-react";

export default function HomepageLink({ className }) {
  return (
    <Link href="/" className={className}>
      <Globe size={16} aria-hidden="true" />
      Homepage
    </Link>
  );
}
