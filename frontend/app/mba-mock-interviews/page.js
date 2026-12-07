import ServiceOverview from "../../components/public/ServiceOverview";
import { pageMetadata } from "../../lib/seo";

const path = "/mba-mock-interviews";
const title = "Online MBA Mock Interviews";
const description = "Practise for an MBA personal interview (PI) with a PeerSupport mentor. Work through follow-up questions about your background, MBA goals and school choices, then use the feedback to rehearse again.";

export const metadata = pageMetadata({ path, title, description });

const sections = [
  {
    heading: "What happens in a mock interview?",
    body: "Share your target school and your profile before the call. Ask the mentor to conduct a timed interview, follow up on your answers and leave time to debrief. The exact format depends on the session you select.",
    bullets: [
      "Practise your introduction, why you want an MBA and why you are applying to that school.",
      "Expect follow-ups about projects, academics, work experience, career changes or gaps in your profile.",
      "Ask the mentor to point out one answer to shorten and one claim that needs stronger evidence.",
    ],
  },
  {
    heading: "What useful feedback sounds like",
    body: "Illustrative example: “You explained why the project mattered, but I could not tell which decision you made. Name the trade-off you faced, the option you chose and the result you measured. Try answering again in 60 seconds.”",
  },
  {
    heading: "Is one mock enough?",
    body: "Use the first mock to find the gaps. Rewrite the weakest answers, practise unscripted follow-ups, and repeat the mock if you still need to test changes under time pressure. Check the latest admissions instructions from each school for any separate writing or group exercise.",
  },
];

export default function MbaMockInterviewsPage() {
  return <ServiceOverview path={path} title={title} description={description} topic="interviews" sections={sections}
    related={[
      { href: "/resources/iim-interview-preparation", label: "Use the seven-day IIM interview preparation plan" },
      { href: "/cat-mentorship", label: "Explore one-to-one CAT mentorship" },
    ]} />;
}
