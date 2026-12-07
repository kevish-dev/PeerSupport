import HighlightPill from "../ui/HighlightPill";
import CircularFeatureCard from "../ui/CircularFeatureCard";
import { CircleDot, Clock, Map, XCircle, CheckCircle2, Sparkles, Trophy, Rocket, Target, ArrowDown } from "lucide-react";

const problems = [
  {
    icon: Map,
    title: "Lack of Guidance",
    description: "No insider perspectives from top colleges"
  },
  {
    icon: XCircle,
    title: "Limited Mentor Access",
    description: "Hard to find experienced B-school mentors"
  },
  {
    icon: Clock,
    title: "Generic Preparation",
    description: "One-size-fits-all courses don't work"
  }
];

const solutions = [
  {
    icon: CheckCircle2,
    title: "Direct Access",
    description: "Choose a mentor for a one-to-one session"
  },
  {
    icon: Sparkles,
    title: "Personalized",
    description: "Customized guidance for your profile"
  },
  {
    icon: Trophy,
    title: "Clear Next Steps",
    description: "Decide what to practise after each session"
  }
];

const VB = 540;
const CX = 270;
const CY = 270;
const RING_R = 180;
const NODE = 75;

function JourneyCenter() {
  return (
    <div className="flex flex-col items-center">
      <div
        className="flex h-19 w-19 items-center justify-center rounded-full border-[3px] border-[#1f2937] bg-white sm:h-22 sm:w-22"
        style={{ boxShadow: "5px 5px 0 0 #FFB800" }}
      >
        <Rocket className="text-[#5061E4]" size={34} strokeWidth={2.25} aria-hidden />
      </div>
      <p className="mt-3 text-center text-base font-extrabold tracking-tight text-[#1f2937] sm:text-lg">
        Our Journey
      </p>
    </div>
  );
}

/** Polar degrees: 0 = right; problems on top arc, solutions on bottom arc */
function JourneyRing() {
  const angles = [
    { item: problems[1], accent: "orange", deg: -150 }, // Limited Mentor Access
    { item: problems[2], accent: "orange", deg: -90 },  // Generic Preparation
    { item: problems[0], accent: "orange", deg: -30 },  // Lack of Guidance
    { item: solutions[0], accent: "blue", deg: 150 },   // Direct Access
    { item: solutions[1], accent: "blue", deg: 90 },    // Personalized
    { item: solutions[2], accent: "blue", deg: 30 }     // Proven Results
  ];

  return (
    <div className="mx-auto w-full max-w-150">
      <svg
        className="h-auto w-full text-[#d1d5db]"
        viewBox={`0 0 ${VB} ${VB}`}
        role="img"
        aria-label="Problems and solutions journey"
      >
        <foreignObject x={CX - 56} y={CY - 70} width="112" height="150">
          <div className="flex h-full w-full items-center justify-center" xmlns="http://www.w3.org/1999/xhtml">
            <JourneyCenter />
          </div>
        </foreignObject>

        {angles.map(({ item, accent, deg }) => {
          const rad = (deg * Math.PI) / 180;
          const px = CX + RING_R * Math.cos(rad);
          const py = CY + RING_R * Math.sin(rad);
          return (
            <foreignObject key={item.title} x={px - NODE} y={py - NODE} width={NODE * 2} height={NODE * 2}>
              <div
                className="flex h-full w-full items-center justify-center"
                xmlns="http://www.w3.org/1999/xhtml"
              >
                <CircularFeatureCard {...item} accent={accent} compact />
              </div>
            </foreignObject>
          );
        })}
      </svg>
    </div>
  );
}

function MobileJourneyList() {
  return (
    <div className="w-full flex flex-col gap-6 py-2">
      {/* Problems Header */}
      <div className="flex items-center justify-center">
        <HighlightPill text="Common Challenges" variant="orange" className="border-2 border-[#1f2937] font-extrabold shadow-[3px_3px_0_0_#1f2937]" />
      </div>

      {/* Problems Grid */}
      <div className="grid grid-cols-1 gap-3.5">
        {problems.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.title}
              className="flex items-center gap-3.5 rounded-2xl border-2 border-[#1f2937] bg-white p-4 shadow-[3px_3px_0_0_#F59E0B]"
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-[#1f2937] bg-[#F59E0B] text-white">
                <Icon size={20} strokeWidth={2.5} />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-extrabold text-[#1f2937]">{item.title}</h3>
                <p className="text-xs text-[#6b7280] leading-snug mt-0.5">{item.description}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Central Connector */}
      <div className="flex flex-col items-center justify-center py-2">
        <div className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-[#1f2937] bg-white shadow-[3px_3px_0_0_#FFB800]">
          <Rocket className="text-[#5061E4]" size={24} strokeWidth={2.5} />
        </div>
        <div className="mt-1 flex items-center gap-1 text-xs font-black uppercase tracking-wider text-[#5061E4]">
          <span>Our Solution</span>
          <ArrowDown size={14} />
        </div>
      </div>

      {/* Solutions Header */}
      <div className="flex items-center justify-center">
        <HighlightPill text="How We Help You" variant="blue" className="border-2 border-[#1f2937] font-extrabold shadow-[3px_3px_0_0_#1f2937]" />
      </div>

      {/* Solutions Grid */}
      <div className="grid grid-cols-1 gap-3.5">
        {solutions.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.title}
              className="flex items-center gap-3.5 rounded-2xl border-2 border-[#1f2937] bg-white p-4 shadow-[3px_3px_0_0_#5061E4]"
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-[#1f2937] bg-[#5061E4] text-white">
                <Icon size={20} strokeWidth={2.5} />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-extrabold text-[#1f2937]">{item.title}</h3>
                <p className="text-xs text-[#6b7280] leading-snug mt-0.5">{item.description}</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function BackgroundCream() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      <div className="absolute -right-16 top-8 h-64 w-64 rounded-full bg-[#5061E4]/6 blur-2xl" />
      <div className="absolute -left-20 bottom-10 h-72 w-72 rounded-full bg-[#F59E0B]/10 blur-2xl" />
    </div>
  );
}

export default function ProblemsSolutionsSection() {
  return (
    <section className="relative overflow-hidden bg-[#FFF8F4] px-4 pb-12 pt-12 sm:px-6 sm:pt-20 sm:pb-16 lg:px-10">
      <BackgroundCream />

      <div className="relative mx-auto max-w-5xl">
        <div className="flex flex-col items-center text-center">
          <HighlightPill text="About Us" variant="primary" icon={<Target size={16} />} />

          <h2 className="mt-4 sm:mt-6 max-w-3xl text-2xl xs:text-3xl sm:text-4xl lg:text-[2.5rem] font-extrabold leading-[1.15] tracking-[-0.03em] text-[#1f2937] break-words">
            From Problems to{" "}
            <span className="text-[#5061E4]">Solutions</span>
          </h2>

          <p className="mx-auto mt-3 sm:mt-4 max-w-2xl text-xs xs:text-sm sm:text-base leading-relaxed text-[#6b7280]">
            We identified the challenges MBA aspirants face and built a platform to solve them.
          </p>
        </div>

        {/* Desktop Circular Ring */}
        <div className="mt-12 hidden md:flex flex-col items-center gap-8">
          <HighlightPill text="Problems" variant="orange" className="border-2 border-[#1f2937] font-bold shadow-[3px_3px_0_0_#1f2937]" />
          <JourneyRing />
          <HighlightPill text="Solutions" variant="blue" className="border-2 border-[#1f2937] font-bold shadow-[3px_3px_0_0_#1f2937]" />
        </div>

        {/* Mobile Responsive Stacked Cards */}
        <div className="mt-8 block md:hidden">
          <MobileJourneyList />
        </div>
      </div>
    </section>
  );
}
