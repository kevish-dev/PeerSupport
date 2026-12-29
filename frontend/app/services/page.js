import Link from "next/link";
import {
  ArrowUpRight, ChartColumn, CircleCheck, FileText, GraduationCap, Layers,
  ListFilter, MessageSquareText, MessagesSquare, Pencil, Plus, TrendingUp,
} from "lucide-react";
import PublicShell from "../../components/public/PublicShell";
import { absoluteUrl, JsonLd, ORGANIZATION_ID, pageMetadata } from "../../lib/seo";
import styles from "./Services.module.css";

const path = "/services";
const title = "MBA Mentorship & Admissions Guidance Services";
const description = "Explore PeerSupport's four MBA guidance services: 1:1 mentorship, SOP and resume review, B-school experience and college selection, and mock interviews.";

export const metadata = pageMetadata({ path, title, description });

const services = [
  {
    id: "mentorship",
    title: "1:1 Mentorship",
    image: "/services/mentorship.webp",
    alt: "An MBA aspirant speaking with a mentor in a one-to-one session",
    description: "Get an individual perspective from someone who has navigated the MBA journey. Talk through your goals, uncertainties and next steps in a candid conversation shaped around your circumstances.",
    benefits: [
      [CircleCheck, "Clarify your goals"],
      [ArrowUpRight, "Plan your next steps"],
      [Plus, "Gain peer perspective"],
    ],
    action: "Explore 1:1 Mentorship",
    href: "/cat-mentorship",
  },
  {
    id: "sop-resume",
    title: "SOP & Resume Review",
    image: "/services/sop_resume.webp",
    alt: "An applicant reviewing a statement of purpose and resume",
    description: "Present your experiences with clarity and purpose. Get thoughtful feedback to strengthen your Statement of Purpose and resume, communicate your achievements and build a coherent application narrative.",
    benefits: [
      [Pencil, "Refine your narrative"],
      [FileText, "Highlight your strengths"],
      [Layers, "Improve profile positioning"],
    ],
    action: "Explore SOP & Resume Review",
    href: "/find-mentors?specialization=Resume+Review",
  },
  {
    id: "bschool",
    title: "B-School Experience & College Selection",
    image: "/services/bschool.webp",
    alt: "Students exploring a business school campus",
    description: "Look beyond rankings and brochures. Understand the realities of academics, campus culture, placements and opportunities through first-hand student perspectives, then compare colleges against your own priorities.",
    benefits: [
      [GraduationCap, "Understand campus life"],
      [ChartColumn, "Explore career outcomes"],
      [ListFilter, "Compare your options"],
    ],
    action: "Explore B-School Guidance",
    href: "/find-mentors?specialization=College+Selection",
  },
  {
    id: "mock-interview",
    title: "Mock Interview",
    image: "/services/mock_interview.webp",
    alt: "An MBA candidate practising with an interview panel",
    description: "Practise communicating your story in a realistic interview setting. Work through questions based on your profile, experience and ambitions, then use constructive feedback to sharpen your answers and build confidence.",
    benefits: [
      [MessageSquareText, "Practise real questions"],
      [MessagesSquare, "Get useful feedback"],
      [TrendingUp, "Improve your interview skills"],
    ],
    action: "Explore Mock Interview",
    href: "/mba-mock-interviews",
  },
];

const resources = [
  {
    label: "Official CAT website",
    href: "https://iimcat.ac.in/",
    description: "Exam notifications, registration and official updates.",
  },
  {
    label: "NIRF Management Rankings",
    href: "https://www.nirfindia.org/Rankings/2025/ManagementRanking.html",
    description: "A published ranking framework to use as one comparison input.",
  },
  {
    label: "IIM Ahmedabad Admissions",
    href: "https://www.iima.ac.in/academics/mba/admissions",
    description: "An example of an institute's official programme and admissions information.",
  },
];

const questions = [
  {
    question: "Which PeerSupport service should I choose?",
    answer: "Choose 1:1 Mentorship for broader guidance, SOP & Resume Review for application documents, B-School Experience & College Selection when comparing institutions, and Mock Interview when preparing for admission interviews.",
  },
  {
    question: "Can I use more than one service?",
    answer: "Yes. Your needs may change as you move through the MBA journey. You might begin with mentorship, refine your application documents later and use a mock interview closer to the selection process.",
  },
  {
    question: "Does mentorship guarantee admission?",
    answer: "No. Admission decisions are made by individual institutions and depend on their selection criteria and applicant pool. PeerSupport guidance is intended to help you prepare, communicate your profile and make informed decisions.",
  },
];

export default function ServicesPage() {
  return (
    <PublicShell fullWidth>
      <JsonLd data={{
        "@context": "https://schema.org",
        "@type": "WebPage",
        url: absoluteUrl(path),
        name: title,
        description,
        about: { "@id": ORGANIZATION_ID, "@type": "Organization", name: "PeerSupport" },
        mainEntity: {
          "@type": "ItemList",
          name: "PeerSupport services",
          itemListElement: services.map((service, index) => ({
            "@type": "ListItem",
            position: index + 1,
            name: service.title,
            url: absoluteUrl(`${path}#${service.id}`),
          })),
        },
      }} />

      <div className={styles.page} data-replay-public-copy="">
        <section className={styles.hero}>
          <div className={`${styles.wrap} ${styles.heroGrid}`}>
            <div>
              <div className={styles.eyebrow}>Our services</div>
              <h1>Guidance for every stage of your <em>MBA journey.</em></h1>
              <p>From understanding your options to preparing your application and interview, get practical perspective from people who have experienced the journey themselves.</p>
              <a className={styles.button} href="#services">Explore our services <span aria-hidden="true">→</span></a>
              <div className={styles.note}>Personalised support. First-hand experience. Better-informed decisions.</div>
            </div>
            <img className={styles.heroImage} src="/services/mentorship.webp" fetchPriority="high"
              alt="Two peers connecting in an online MBA mentorship conversation" />
          </div>
        </section>

        <section className={`${styles.wrap} ${styles.services}`} id="services">
          <div className={styles.sectionHeading}>
            <div className={styles.eyebrow}>How we can help</div>
            <h2>Four services. A more supported journey.</h2>
            <p>Choose the guidance that fits the question you are working through right now.</p>
          </div>
          <div className={styles.serviceList} data-motion-grid="">
            {services.map(service => (
              <article className={styles.service} key={service.id} id={service.id}>
                <img className={styles.serviceImage} src={service.image} alt={service.alt} loading="lazy" />
                <div>
                  <h3>{service.title}</h3>
                  <p>{service.description}</p>
                  <ul className={styles.benefits}>
                    {service.benefits.map(([Icon, benefit]) => (
                      <li key={benefit}><Icon size={18} strokeWidth={1.8} aria-hidden="true" />{benefit}</li>
                    ))}
                  </ul>
                  <Link className={styles.serviceLink} href={service.href}>
                    {service.action} <span aria-hidden="true">→</span>
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className={`${styles.wrap} ${styles.resources}`} id="resources">
          <div className={styles.resourceHead}>
            <div>
              <div className={styles.eyebrow}>Useful starting points</div>
              <h2>Research with reliable sources.</h2>
            </div>
            <p>Use official information to understand admission requirements and compare programmes. Pair it with first-hand perspectives to see what the experience may look like.</p>
          </div>
          <ul className={styles.resourceLinks}>
            {resources.map(resource => (
              <li key={resource.href}>
                <a href={resource.href} target="_blank" rel="noopener noreferrer">
                  {resource.label} <span aria-hidden="true">↗</span>
                </a>
                <p>{resource.description}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className={styles.faq} id="faq">
          <div className={`${styles.wrap} ${styles.faqGrid}`}>
            <div>
              <div className={styles.eyebrow}>A few useful answers</div>
              <h2>Before you begin.</h2>
              <p>A quick guide to choosing the right kind of support.</p>
            </div>
            <div className={styles.faqList}>
              {questions.map(({ question, answer }) => (
                <details key={question}>
                  <summary>{question}</summary>
                  <p>{answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className={`${styles.wrap} ${styles.closing}`} id="contact">
          <div className={styles.eyebrow}>Start where you are</div>
          <h2>You do not have to figure out every step alone.</h2>
          <p>Find the guidance that meets your current need and take your next step with greater clarity.</p>
          <Link className={styles.button} href="/find-mentors">Explore PeerSupport <span aria-hidden="true">↗</span></Link>
        </section>
      </div>
    </PublicShell>
  );
}
