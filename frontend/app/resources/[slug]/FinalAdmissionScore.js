import Link from "next/link";
import styles from "./FinalAdmissionScore.module.css";

const schools = [
  {
    name: "Ahmedabad",
    headline: "The interview carries half the final score",
    programme: "PGP 2027–29 · CAT 2026",
    weights: [
      ["pi", "Personal Interview", 50],
      ["writing", "Analytical Writing", 10],
      ["composite", "Normalised composite", 40],
    ],
    paragraphs: [
      "IIM Ahmedabad calculates its Final Composite Score using three components: Personal Interview (50%), Analytical Writing Test (10%) and Normalised Composite Score (40%). The normalised composite score is not simply the CAT percentile. It incorporates CAT performance and an application rating based on specified profile parameters.",
      "For this cycle, the raw composite uses an application-rating component and CAT performance, followed by normalisation within undergraduate disciplines. The application rating considers school and undergraduate performance, work experience and gender diversity.",
    ],
    takeaway: "The interview is particularly consequential. Half of the final score comes from the Personal Interview, while the remaining components still preserve the role of CAT and the wider profile.",
    url: "https://iima.ac.in/sites/default/files/2026-09/AdmissionProcedure_PGP_1009_2026.pdf",
    link: "Read IIM Ahmedabad's official admission procedure ↗",
    source: "IIM Ahmedabad — PGP Admission Procedure 2027–29",
  },
  {
    name: "Calcutta",
    headline: "Personal Interview carries 48%",
    programme: "MBA 2027–29 · CAT 2026",
    weights: [
      ["pi", "Personal Interview", 48],
      ["cat", "CAT", 30],
      ["writing", "WAT", 8],
      ["work", "Work experience", 8],
      ["diversity", "Academic diversity", 6],
    ],
    paragraphs: [
      "IIM Calcutta's final selection formula does not assign separate Class 10, Class 12 or graduation marks as final-score components. It evaluates CAT, PI, WAT, work experience and academic diversity.",
    ],
    takeaway: "The interview is the largest individual component. Academic performance still matters in the broader admission process, but the final selection formula is not simply a repetition of the shortlisting formula.",
    url: "https://www.iimcal.ac.in/programs/pgp/admission/admission-policy/admission-procedure-for-domestic-candidates",
    link: "Read IIM Calcutta's official admission procedure ↗",
    source: "IIM Calcutta — Admission Procedure for Domestic Candidates",
  },
  {
    name: "Kozhikode",
    headline: "Work experience carries 12%",
    programme: "PGP 2027–29 · CAT 2026",
    weights: [
      ["cat", "CAT index score", 43],
      ["pi", "Personal Interview", 40],
      ["verbal", "Verbal articulation", 5],
      ["work", "Work experience", 12],
    ],
    paragraphs: [
      "The 2027–29 policy uses a Verbal Articulation Score rather than a separate WAT component in its final formula. Work experience is subject to qualifying conditions, including the institute's definition of eligible experience and applicable cut-off date.",
    ],
    takeaway: "Professional experience can contribute meaningfully to the final score. Freshers should not assume they are automatically disadvantaged across all IIMs.",
    url: "https://iimk.ac.in/uploads/programsmenu/PGP%20Admissions%20Policy%2027-29%20%281%29_20261208042925.pdf",
    link: "Read IIM Kozhikode's official admission policy ↗",
    source: "IIM Kozhikode — PGP Admissions Policy 2027–29",
  },
  {
    name: "Indore",
    headline: "Sectional CAT performance matters after the interview call",
    programme: "PGP 2027–29 · CAT 2026",
    weights: [
      ["varc", "CAT VARC", 20],
      ["dilr", "CAT DILR", 10],
      ["qa", "CAT QA", 10],
      ["pi", "Personal Interview", 45],
      ["academics", "Class 10 + 12", 10],
      ["diversity", "Diversity", 5],
    ],
    paragraphs: [
      "The final formula gives VARC 20 points, while DILR and QA receive 10 points each. The interview carries 45 points. CAT sectional scores are evaluated using the policy's specified method, and candidates must also meet applicable minimum PI requirements.",
    ],
    takeaway: "Your sectional performance continues to matter after you receive an interview call. PI preparation is essential, but so is understanding how your CAT section scores contribute to the final formula.",
    url: "https://iimidr.ac.in/wp-content/uploads/2026/11/Admissions-Procedure-PGP-2027-29-Batch.pdf",
    link: "Read IIM Indore's official admission procedure ↗",
    source: "IIM Indore — PGP Admission Procedure 2027–29",
  },
  {
    name: "Lucknow",
    headline: "CAT, academics, WAT and PI work together",
    programme: "MBA 2027–29 · CAT 2026",
    weights: [
      ["cat", "CAT", 30],
      ["pi", "Personal Interview", 40],
      ["writing", "WAT", 10],
      ["academics", "Academics", 10],
      ["work", "Work experience", 5],
      ["diversity", "Diversity", 5],
    ],
    paragraphs: [
      "For the flagship MBA programme, the published final selection policy also specifies a minimum PI performance requirement: candidates must secure at least 12 out of 40 in the Personal Interview to be considered for the final merit list.",
    ],
    takeaway: "A strong composite score cannot compensate for failing a mandatory minimum PI requirement.",
    url: "https://www.iiml.ac.in/sites/default/files/upload/news/573921088IIML%20Admission%20Policy%20Batch%202027-2029.pdf",
    link: "Read IIM Lucknow's official admission policy ↗",
    source: "IIM Lucknow — Admission Policy 2027–29",
  },
];

// Keep the comparison and individual charts on the same published weights.
const components = [
  ["CAT", ["cat", "varc", "dilr", "qa", "composite"]],
  ["Personal Interview", ["pi"]],
  ["WAT / AWT", ["writing"]],
  ["Verbal articulation", ["verbal"]],
  ["Academics", ["academics"]],
  ["Work experience", ["work"]],
  ["Diversity", ["diversity"]],
];

function pointsFor(school, keys) {
  const composite = school.weights.find(([key]) => key === "composite");
  if (composite) {
    if (keys.includes("composite")) return `${composite[2]}*`;
    if (["academics", "work", "diversity"].includes(keys[0])) return "Included*";
  }
  return school.weights.reduce((sum, [key, , points]) => keys.includes(key) ? sum + points : sum, 0) || "—";
}

function Comparison() {
  return (
    <figure className={styles.comparison}>
      <h3 id="comparison-title">The 100-point comparison</h3>
      <p>Final selection components · flagship programmes where specified</p>
      <p className={styles.hint}>Scroll sideways to compare all five IIMs →</p>
      <div className={styles.scroll} tabIndex={0} role="region" aria-labelledby="comparison-title">
        <table aria-labelledby="comparison-title" aria-describedby="comparison-note">
          <thead>
            <tr>
              <th scope="col">Component</th>
              {schools.map(school => <th key={school.name} scope="col">{school.name}</th>)}
            </tr>
          </thead>
          <tbody>
            {components.map(([label, keys]) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                {schools.map(school => <td key={school.name}>{pointsFor(school, keys)}</td>)}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Total</th>
              {schools.map(school => (
                <td key={school.name}>{school.weights.reduce((total, [, , weight]) => total + weight, 0)}</td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
      <figcaption id="comparison-note">*IIM Ahmedabad's 40 points represent a normalised composite score, not CAT alone. Its composite incorporates CAT and application-rating components. Dashes mean no separate component in the published final formula. Weightages are not candidate marks. Verify programme-specific policies before relying on this comparison.</figcaption>
    </figure>
  );
}

function SchoolBreakdowns() {
  return (
    <div className={styles.schools}>
      {schools.map((school, index) => (
        <details key={school.name} open={index === 0}>
          <summary>
            <strong>IIM {school.name}</strong>
            <span>{school.headline}</span>
          </summary>
          <div>
            <figure>
              <figcaption>{school.programme}</figcaption>
              <div className={styles.weights} aria-hidden="true">
                {school.weights.map(([key, , value]) => (
                  <span key={key} data-factor={key} style={{ width: `${value}%` }} />
                ))}
              </div>
              <ul aria-label={`IIM ${school.name} final score weights`}>
                {school.weights.map(([key, label, value]) => (
                  <li key={key} data-factor={key}>{label} <strong>{value}%</strong></li>
                ))}
              </ul>
            </figure>
            {school.paragraphs.map(text => <p key={text}>{text}</p>)}
            <p><strong>What this means:</strong> {school.takeaway}</p>
            <a href={school.url} target="_blank" rel="noopener noreferrer">{school.link}</a>
          </div>
        </details>
      ))}
    </div>
  );
}

const example = [
  ["CAT", 30, 24],
  ["PI", 48, 38],
  ["WAT", 8, 6],
  ["Academic diversity", 6, 4],
  ["Work experience", 8, 5],
];

function WorkedExample() {
  const score = example.reduce((sum, [, , points]) => sum + points, 0);
  return (
    <figure className={styles.worksheet}>
      <figcaption id="example-title">
        <span>IIM Calcutta</span>
        Illustrative candidate score
      </figcaption>
      <div className={styles.result}>
        <strong>{score}</strong> / 100
      </div>
      <table aria-labelledby="example-title">
        <thead>
          <tr><th scope="col">Component</th><th scope="col">Maximum</th><th scope="col">Points</th></tr>
        </thead>
        <tbody>
          {example.map(([component, max, points]) => (
            <tr key={component}><th scope="row">{component}</th><td>{max}</td><td>{points}</td></tr>
          ))}
        </tbody>
        <tfoot>
          <tr><th scope="row">Total</th><td>100</td><td>{score}</td></tr>
        </tfoot>
      </table>
    </figure>
  );
}

export default function FinalAdmissionScore() {
  return (
    <>
      <nav className={styles.contents} aria-label="In this article">
        <a href="#compare-iims">Compare the five IIMs</a>
        <a href="#worked-example">Worked example</a>
        <a href="#questions">FAQs</a>
      </nav>
      <p className="standfirst">There is a moment in the MBA admission journey when the question changes. Before the interview, you wonder whether your CAT percentile will get you a call. After the interview, a different question takes over: <em>How much does my interview actually matter?</em></p>
      <p>A candidate with an excellent CAT percentile may not necessarily secure a final offer. Another candidate with a comparatively lower percentile may perform exceptionally well in the subsequent selection stages and secure admission.</p>
      <p>This is not necessarily an inconsistency. It is a consequence of how IIMs design their final selection processes. The final admission decision is not simply a continuation of the CAT ranking. It is a fresh evaluation, using institute-specific weightages, assessment components and eligibility conditions.</p>

      <h2>Two stages, two different calculations</h2>
      <p>An IIM may use different formulas for <Link href="/resources/shortlisting-business-schools">interview shortlisting</Link> and final admission. The process generally has two distinct evaluation stages.</p>
      <div className={styles.pair}>
        <div>
          <span>Stage 01</span>
          <h3>Interview shortlisting</h3>
          <p>CAT performance, academic record, work experience and other applicable profile factors.</p>
          <p><strong>Objective</strong> · decide whom to interview.</p>
        </div>
        <div>
          <span>Stage 02</span>
          <h3>Final admission evaluation</h3>
          <p>CAT, PI, WAT or other assessments, academics and applicable profile components.</p>
          <p><strong>Objective</strong> · prepare the final merit list.</p>
        </div>
      </div>
      <p>Receiving an interview call does not mean your admission score has already been determined. The final score is calculated after the institute evaluates the relevant components of your candidature.</p>

      <h2>What goes into your final admission score?</h2>
      <p>Think of your application as a collection of different dimensions rather than a single examination score. These are common components, not a universal formula. Some may not appear in an institute's final score at all.</p>
      <dl className={styles.factors}>
        <div>
          <dt>CAT performance</dt>
          <dd>Overall or sectional scores, depending on the institute's formula. Some institutions use scaled scores rather than percentiles.</dd>
        </div>
        <div>
          <dt>Personal Interview</dt>
          <dd>Academic understanding, communication, reasoning, motivation, awareness and suitability.</dd>
        </div>
        <div>
          <dt>Written Ability Test</dt>
          <dd>Where applicable, the ability to organise ideas, construct arguments and communicate in writing.</dd>
        </div>
        <div>
          <dt>Academic performance</dt>
          <dd>Class 10, Class 12 and graduation performance, where included in the final formula.</dd>
        </div>
        <div>
          <dt>Work experience</dt>
          <dd>Eligible professional experience, subject to institute-defined conditions and cut-off dates.</dd>
        </div>
        <div>
          <dt>Diversity and other factors</dt>
          <dd>Academic diversity, gender diversity and other parameters specified by the institute.</dd>
        </div>
      </dl>

      <h2 id="compare-iims">Five IIMs, five different final admission formulas</h2>
      <p>The same CAT performance can contribute differently to final selection at different IIMs. The following comparison summarises published final-selection weightages for the 2027–29 batch, based on CAT 2026.</p>
      <Comparison />
      <SchoolBreakdowns />

      <h2>What does normalisation actually mean?</h2>
      <p>Normalisation is a method of converting different candidate scores into comparable values according to a specified institutional formula. It is not the same as adding a fixed percentage to everybody's score.</p>
      <figure className={styles.equation}>
        <div aria-label="Z equals X minus mu, divided by sigma" role="math">
          Z = <span><span>X − μ</span><span>σ</span></span>
        </div>
        <figcaption>
          <strong>X</strong> = candidate&apos;s score<br />
          <strong>μ</strong> = relevant group mean<br />
          <strong>σ</strong> = standard deviation
        </figcaption>
      </figure>
      <p>For example, IIM Indore uses a Z-score-based method for certain academic and PI components. IIM Ahmedabad normalises its composite scores within undergraduate disciplines. The comparison group and conversion method depend on the institute's policy.</p>
      <p>A normalised score is meaningful only in the context of the institute's stated method. Do not compare raw scores from different institutes as if they were interchangeable.</p>

      <h2 id="worked-example">A worked example: How the final score comes together</h2>
      <p>Consider a hypothetical candidate under IIM Calcutta's published final-selection structure. The following points are illustrative weighted component scores, not an actual candidate result.</p>
      <WorkedExample />
      <p>The arithmetic is straightforward: 24 + 38 + 6 + 4 + 5 = 77. But 77 does not automatically translate into an admission offer. The candidate must be ranked against the relevant applicant pool, within the applicable category and programme, and subject to selection conditions and available seats.</p>
      <blockquote>A final composite score is a ranking instrument, not a guaranteed admission threshold.</blockquote>

      <h2>Why two candidates with similar CAT percentiles can receive different outcomes</h2>
      <p>Imagine two candidates with similar CAT performance. One has strong academic records and performs exceptionally well in the interview. The other has more work experience but a comparatively weaker interview. Their final scores can differ substantially.</p>
      <div className={styles.pair}>
        <div>
          <span>Candidate A</span>
          <h3>The academic achiever</h3>
          <p>Strong school and graduation performance.</p>
          <p>Limited professional experience.</p>
          <p>Excellent interview performance.</p>
        </div>
        <div>
          <span>Candidate B</span>
          <h3>The experienced professional</h3>
          <p>Moderate academic performance.</p>
          <p>Substantial eligible work experience.</p>
          <p>Average interview performance.</p>
        </div>
      </div>
      <p>Neither profile is universally superior. The outcome depends on how each candidate's strengths translate into points under the relevant institute's formula.</p>

      <h2>What should you focus on after receiving an IIM interview call?</h2>
      <p>Once the shortlist arrives, your priorities should change. You have already completed the examination. The next opportunity lies in the components that remain to be evaluated.</p>
      <ol className={styles.steps}>
        <li><strong>Build command over your academic background.</strong> Revisit your graduation subjects. Understand the fundamentals and be ready to explain your academic choices.</li>
        <li><strong>Develop a coherent personal narrative.</strong> Understand your decisions, achievements, setbacks and the experiences that have shaped you.</li>
        <li><strong>Prepare your <Link href="/resources/why-mba-interview-question">Why MBA answer</Link>.</strong> Connect previous experiences with the capabilities you want to develop and the career direction you intend to pursue.</li>
        <li><strong>Understand your professional experience.</strong> Be able to discuss your organisation, industry, responsibilities, contributions and learning.</li>
        <li><strong>Develop business awareness.</strong> Follow important economic, corporate, technological and public-policy developments. Use the <Link href="/resources/gdpi-wat-preparation">current affairs exercises</Link> to practise explaining what a story means for a business.</li>
        <li><strong>Practise structured communication.</strong> Articulate arguments, acknowledge different perspectives and respond thoughtfully to unfamiliar questions.</li>
      </ol>
      <p>The purpose of interview preparation is not to manufacture a perfect candidate. It is to help you communicate the substance of your existing experiences and thinking.</p>

      <h2 id="questions">Frequently asked questions</h2>
      <div className={styles.questions}>
        <details>
          <summary>How do IIMs calculate the final admission score?</summary>
          <div><p>IIMs calculate a weighted composite score using parameters specified in their admission policies. These may include CAT performance, Personal Interview, WAT, academic records, work experience and diversity factors.</p></div>
        </details>
        <details>
          <summary>Does CAT percentile matter after the interview call?</summary>
          <div><p>Yes. Several IIMs continue to assign weightage to CAT performance in their final selection formula. The weightage differs across institutions.</p></div>
        </details>
        <details>
          <summary>Does the Personal Interview carry more weight than CAT?</summary>
          <div><p>At some IIMs, yes. For the 2027–29 batch, PI carries 50% at IIM Ahmedabad, 48% at IIM Calcutta, 45% at IIM Indore and 40% at IIM Kozhikode and Lucknow.</p></div>
        </details>
        <details>
          <summary>Does work experience improve the final admission score?</summary>
          <div><p>It can. IIM Kozhikode assigns 12% to work experience in its 2027–29 final formula. Other institutions use different weightages and eligibility rules.</p></div>
        </details>
        <details>
          <summary>Is WAT compulsory for every IIM?</summary>
          <div><p>No. Assessment formats vary. IIM Kozhikode's 2027–29 policy uses a Verbal Articulation Score in its final formula rather than a separate WAT component.</p></div>
        </details>
        <details>
          <summary>Can a fresher get into an IIM?</summary>
          <div><p>Yes. Work experience is not a universal eligibility requirement for the flagship two-year MBA programmes. Freshers can compete under the applicable admission criteria.</p></div>
        </details>
        <details>
          <summary>Can a high composite score guarantee admission?</summary>
          <div><p>No. Final offers depend on the category-wise merit list, programme, available seats, applicable reservation norms and institute-specific conditions.</p></div>
        </details>
      </div>

      <h2>The interview is a different kind of evaluation.</h2>
      <p>The difference between receiving an interview call and converting it into an admission offer often lies in the quality of preparation. Learn from people who have navigated the process, understand <Link href="/resources/iim-interview-preparation">what interview panels look for</Link>, and build the confidence to explain your journey.</p>
      <p><Link href="/find-mentors">Explore mentorship at Peer Support →</Link></p>

      <section className={styles.references}>
        <h2>Sources and further reading</h2>
        <ol>
          {schools.map(school => (
            <li key={school.name}>
              <a href={school.url} target="_blank" rel="noopener noreferrer">{school.source}</a>
            </li>
          ))}
        </ol>
        <p>Editorial note: This article explains published admission policies for the 2027–29 batch based on CAT 2026. Weightages, assessment formats and selection rules may change. Candidates should consult the latest official policy for their programme before making admission decisions.</p>
      </section>
    </>
  );
}
