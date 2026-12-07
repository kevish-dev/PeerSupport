import { pageMetadata } from "../../lib/seo";

export const metadata = pageMetadata({
  path: "/faq",
  title: "Mentorship and Booking FAQs",
  description: "Find answers about PeerSupport mentorship, MBA mock interviews, booking, cancellations and support.",
});

export default function FaqLayout({ children }) {
  return children;
}
