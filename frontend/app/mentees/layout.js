import HomeFooter from "../../components/home/HomeFooter";
import PublicNavbar from "../../components/public/PublicNavbar";

export default function MenteeProfilesLayout({ children }) {
  return <><PublicNavbar />{children}<HomeFooter /></>;
}
