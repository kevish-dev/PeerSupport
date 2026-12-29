import { editorialGuides } from "./editorialGuides";

export const publicDiscoveryPages = [
  {
    title: "Our Services",
    path: "/services",
    description: "Compare MBA mentorship, SOP and resume review, college selection guidance and mock interviews.",
  },
  {
    title: "CAT Mentorship",
    path: "/cat-mentorship",
    description: "One-to-one guidance on mock scores, study planning and CAT preparation.",
  },
  {
    title: "MBA Mock Interviews",
    path: "/mba-mock-interviews",
    description: "Practise MBA personal interviews with a mentor and get feedback.",
  },
  ...Object.values(editorialGuides),
  {
    title: "Find a Mentor",
    path: "/find-mentors",
    description: "Browse mentor profiles and find help with CAT or MBA interview preparation.",
  },
  {
    title: "Preparation Resources",
    path: "/resources",
    description: "Browse PeerSupport guides for CAT and MBA applicants.",
  },
  {
    title: "Frequently Asked Questions",
    path: "/faq",
    description: "Read common questions about PeerSupport and mentoring sessions.",
  },
];
