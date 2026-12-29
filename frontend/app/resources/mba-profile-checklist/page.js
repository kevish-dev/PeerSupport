import GuideArticle from "../../../components/public/GuideArticle";
import { editorialGuides } from "../../../lib/editorialGuides";
import { pageMetadata } from "../../../lib/seo";

const guide = editorialGuides.profileChecklist;
export const metadata = pageMetadata({ ...guide, type: "article", publishedTime: guide.publishedAt });

const checks = [
  ["Class 10 and Class 12", "Keep both marksheets and record your board, year and subject-wise marks. Calculate the aggregate the programme asks for. For example, IIM Calcutta’s 2027–29 policy uses all subjects shown on each marksheet."],
  ["Graduation", "Collect your transcripts and provisional or final degree certificate. If you have a CGPA, get the conversion rule from your institution. If you are in your final year, record what the school accepts at application time and what it needs later."],
  ["Work experience", "Record start and end dates, role changes and a result you can explain. Use the programme’s cutoff date and rules for what counts. Keep the employment records the school requests, such as experience letters or payslips."],
  ["One school at a time", "Write down the programme, intake, application deadline, test requirements and shortlisting stages. Record the official source beside each requirement so you can recheck it before applying."],
  ["Interview evidence", "Pick one decision, one setback and one example of teamwork from your profile. Write down your own role, the result, and what you would do differently. Check that your examples and dates match the submitted application."],
];

export default function MbaProfileChecklistPage() {
  return (
    <GuideArticle guide={guide}
      answer="Start your MBA profile review with Class 10 and 12 marksheets, your graduation transcript, and documented work dates. Check the current policy for each programme before you calculate percentages, work experience or eligibility."
      related={[
        { href: editorialGuides.percentileChecker.path, label: "Compare CAT percentiles with published IIM cutoffs" },
        { href: "/resources/engineer-vs-non-engineer-iim-interview#preparation", label: "Prepare to explain your degree and projects in an interview" },
        { href: "/resources/gap-years-academics-work-experience", label: "Explain a gap year, low grades or a short stint at work" },
        { href: editorialGuides.interviewPreparation.path, label: "Practise explaining your profile in an IIM interview" },
        { href: "/mba-mock-interviews", label: "Explore MBA mock interviews" },
      ]}>
      <section aria-labelledby="profile-checklist">
        <h2 id="profile-checklist" className="text-xl font-bold text-[var(--ink)]">Before you submit an MBA application</h2>
        <ul className="mt-4 divide-y divide-[var(--rule)] border border-[var(--rule)]">
          {checks.map(([label, details], index) => (
            <li key={label} className="flex items-start gap-3 p-4">
              <input id={`profile-check-${index}`} type="checkbox" aria-describedby={`profile-detail-${index}`} className="mt-2 h-4 w-4 shrink-0 accent-[var(--accent)]" />
              <div>
                <label htmlFor={`profile-check-${index}`} className="font-semibold text-[var(--ink)]">{label}</label>
                <p id={`profile-detail-${index}`}>{details}</p>
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm text-[var(--muted)]">Use these boxes for a quick review. PeerSupport does not save their state.</p>
      </section>
      <section>
        <h2 className="text-xl font-bold text-[var(--ink)]">Keep a school-by-school record</h2>
        <p className="mt-2">For each programme, note the requirement, the value you calculated, the document that supports it and any deadline to obtain missing evidence. For work experience, keep the actual dates so you can recalculate the total using each school’s policy.</p>
        <ul className="mt-3 list-disc space-y-1 pl-5">
          <li><a href="https://iima.ac.in/academics/mba/admissions" className="font-semibold text-[var(--accent)] hover:underline">IIM Ahmedabad MBA admissions</a></li>
          <li><a href="https://www.iimb.ac.in/admissions/pgp-admissions" className="font-semibold text-[var(--accent)] hover:underline">IIM Bangalore PGP admissions</a></li>
          <li><a href="https://www.iimcal.ac.in/programs/pgp/admission/admission-policy/admission-procedure-for-domestic-candidates" className="font-semibold text-[var(--accent)] hover:underline">IIM Calcutta domestic MBA admissions policy</a></li>
        </ul>
      </section>
    </GuideArticle>
  );
}
