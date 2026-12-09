import Link from "next/link";
import { BookOpen, FileText, MessageSquare } from "lucide-react";
import { editorialGuides } from "../../lib/editorialGuides";

const steps = [
  {
    Icon: BookOpen,
    color: "bg-[#F9C41A]",
    title: "Turn mock scores into a study plan",
    description: "Review the questions you skipped, the marks you lost and the time you spent in VARC, DILR and QA. Pick one change to test in your next mock.",
    href: editorialGuides.mockAnalysis.path,
    label: "Use the CAT mock analysis worksheet",
  },
  {
    Icon: FileText,
    color: "bg-[#F5C6AA]",
    title: "Check the programmes you’re applying to",
    description: "Compare the published CAT percentile floors for IIM Calcutta and IIM Lucknow, then review the academic marks and work experience each of your target schools asks for.",
    href: editorialGuides.percentileChecker.path,
    label: "Check published IIM CAT cutoffs",
  },
  {
    Icon: MessageSquare,
    color: "bg-[#CAD1FF]",
    title: "Rehearse the MBA interview",
    description: "Practise answering follow-up questions about your application. Check the official guidance for programmes such as IIM Ahmedabad, Bangalore and Calcutta before rehearsing any writing exercise.",
    href: editorialGuides.interviewPreparation.path,
    label: "Follow the IIM interview preparation plan",
  },
];

export default function ProblemsSolutionsSection() {
  return (
    <section data-replay-public-copy="" id="how-it-works" aria-labelledby="preparation-heading" className="scroll-mt-24 bg-[#FDF5F3] px-4 py-12 sm:px-6 sm:py-20">
      <div className="mx-auto max-w-6xl">
        <h2 id="preparation-heading" className="text-center text-3xl font-extrabold tracking-tight text-[#0d0d0f] sm:text-4xl">
          Prepare for CAT and MBA admissions
        </h2>
        <ul className="mt-8 grid gap-5 md:grid-cols-3">
          {steps.map(({ Icon, color, title, description, href, label }) => (
            <li key={href} className="flex flex-col rounded-2xl border-2 border-[#1a1a1a] bg-white p-5 shadow-[3px_3px_0_0_#1a1a1a]">
              <div className={`flex h-11 w-11 items-center justify-center rounded-xl border-2 border-[#1a1a1a] ${color}`}>
                <Icon size={20} aria-hidden="true" />
              </div>
              <h3 className="mt-4 text-lg font-bold text-[#0d0d0f]">{title}</h3>
              <p className="mt-2 flex-1 text-sm leading-6 text-[#5c5f69]">{description}</p>
              <Link href={href} className="mt-4 font-semibold text-indigo-700 hover:underline">{label}</Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
