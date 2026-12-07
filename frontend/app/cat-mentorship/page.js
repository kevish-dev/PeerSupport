import ServiceOverview from "../../components/public/ServiceOverview";
import { pageMetadata } from "../../lib/seo";

const path = "/cat-mentorship";
const title = "One-to-One CAT Mentorship";
const description = "Get one-to-one guidance for the Common Admission Test (CAT). Bring your mock scores, identify what is holding you back and build a study plan around the time you have.";

export const metadata = pageMetadata({ path, title, description });

const sections = [
  {
    heading: "When a CAT mentor can help",
    body: "A focused session can help if your mock scores have stalled, one section is dragging down your overall score, or you are unsure how to fit preparation around college or work. Choose a mentor based on the problem you want to solve and the session they offer.",
    bullets: [
      "VARC (Verbal Ability and Reading Comprehension) · review where you misread a passage or eliminated the right answer.",
      "DILR (Data Interpretation and Logical Reasoning) · compare the sets you attempted with the ones you could have finished.",
      "QA (Quantitative Aptitude) · separate concept gaps from calculation errors and time spent on questions you could have skipped.",
    ],
  },
  {
    heading: "What to bring to your first session",
    body: "Bring two recent mocks, your available hours for the next week and one question about each section you want to improve. For each mock, note your attempts, accuracy and the time you spent on questions you eventually skipped. That gives you and your mentor something concrete to work from.",
  },
  {
    heading: "What to take away",
    body: "Agree on a short list of changes you can test in your next mock. For example, choose two QA topics to revise, write a rule for when to abandon a DILR set, or track which VARC option types you get wrong. Use the next mock to decide whether those changes helped.",
  },
];

export default function CatMentorshipPage() {
  return <ServiceOverview path={path} title={title} description={description} topic="cat" sections={sections}
    related={[
      { href: "/mba-mock-interviews", label: "Preparing for interviews? Explore MBA mock interviews" },
      { href: "/resources", label: "Browse CAT and MBA preparation guides" },
    ]} />;
}
