import HomeFooter from "../../components/home/HomeFooter";
import { pageMetadata } from "../../lib/seo";
import PublicNavbar from "../../components/public/PublicNavbar";

export const metadata = pageMetadata({
  path: "/find-mentors",
  title: "Find a CAT and MBA Interview Mentor",
  description: "Explore PeerSupport mentors by college, expertise, price and availability. Compare one-to-one mentorship and MBA interview sessions.",
});

export default function FindMentorsLayout({ children }) {
  return <><PublicNavbar />{children}<HomeFooter /></>;
}
