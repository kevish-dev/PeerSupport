export const editorialGuides = {
  interviewPreparation: {
    searchTerms: "IIM interview preparation",
    path: "/resources/iim-interview-preparation",
    title: "How to Prepare for an IIM Interview After CAT",
    description: "A seven-day preparation plan with practice questions, a mock interview rubric and links to official admissions policies.",
    publishedAt: "2026-12-07",
    updatedAt: "2026-12-08",
  },
  mockAnalysis: {
    path: "/cat-mock-analysis",
    title: "CAT Mock Analysis with a Free Review Worksheet",
    description: "Review VARC, DILR and QA using a worked mock example. Download the worksheet and turn a score report into changes to test in your next mock.",
    publishedAt: "2026-12-08",
  },
  studyPlan: {
    searchTerms: "CAT preparation for working professionals",
    path: "/resources/cat-study-plan",
    title: "CAT Study Plan for Working Professionals",
    description: "Build a CAT preparation schedule around a full-time job, with sample six- and ten-hour weeks and a weekly review.",
    publishedAt: "2026-12-08",
  },
  interviewQuestions: {
    searchTerms: "MBA PI questions",
    path: "/resources/mba-interview-questions",
    title: "MBA Personal Interview Questions and Sample Follow-ups",
    description: "Practise Why MBA, Tell me about yourself, work experience and academic questions with examples of how a panel might follow up.",
    publishedAt: "2026-12-08",
  },
  percentileChecker: {
    searchTerms: "CAT percentile checker",
    path: "/resources/cat-percentile-checker",
    title: "CAT 2026 Percentile and IIM Cutoff Checker",
    description: "Check your overall and sectional CAT 2026 percentiles against published first-stage cutoffs for IIM Calcutta and IIM Lucknow.",
    publishedAt: "2026-12-08",
  },
  profileChecklist: {
    path: "/resources/mba-profile-checklist",
    title: "MBA Profile Evaluation Checklist",
    description: "Review Class 10, Class 12, graduation marks and work experience before applying to MBA programmes in India.",
    publishedAt: "2026-12-08",
  },
  gdpiWat: {
    searchTerms: "GDPI preparation GD PI WAT",
    path: "/resources/gdpi-wat-preparation",
    title: "GD-PI-WAT Current Affairs and Domain Preparation",
    description: "Practise MBA group discussions, personal interviews and writing tests with current affairs exercises and prompts from your own academic or work domain.",
    publishedAt: "2026-12-08",
  },
};

export const resourceGuides = Object.values(editorialGuides).filter(guide => guide.path.startsWith("/resources/"));

export const editorialCollections = {
  interviewExperiences: {
    path: "/resources/mba-interview-experiences",
    title: "MBA Interview Experiences",
    description: "Read firsthand interview accounts from MBA applicants, with the programme, admissions cycle and questions they encountered.",
    tag: "Interview Experiences",
    related: { path: "/mba-mock-interviews", label: "Prepare for your own MBA mock interview" },
  },
  studentStories: {
    path: "/student-stories",
    title: "PeerSupport Student Stories",
    description: "Read how PeerSupport mentees approached their preparation, what changed, and what they learnt.",
    tag: "Student Stories",
    related: { path: "/find-mentors", label: "Find a mentor for your preparation" },
  },
};
