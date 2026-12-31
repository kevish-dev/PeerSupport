import { Fragment } from "react";
import data from "./guideContent.json";
import styles from "./TransitionGuide.module.css";

const {
  CH1: documents, CH3: shortlist, CH4: interviewStory, CH5: interview, CH6: offers,
  CH7: joining, CH8: firstMonth, PROFILE: profile,
} = data;

function RichText({ text }) {
  return text.split(/\*\*(.+?)\*\*/g).map((part, index) => (
    index % 2 ? <strong key={index}>{part}</strong> : part
  ));
}

function Paragraph({ text }) {
  return <p><RichText text={text} /></p>;
}

function List({ items, ordered = false, checklist = false }) {
  const Tag = ordered ? "ol" : "ul";
  return (
    <Tag className={checklist ? styles.checklist : ordered ? styles.ordered : styles.bullets}>
      {items.map((item, index) => (
        <li key={index}>
          {checklist ? <label><input type="checkbox" /> <span><RichText text={item} /></span></label>
            : <RichText text={item} />}
        </li>
      ))}
    </Tag>
  );
}

function Table({ label, headers, rows, worksheet = false }) {
  return (
    <div className={styles.table} tabIndex={0} role="region" aria-label={label}>
      <table aria-label={label}>
        {headers && <thead><tr>{headers.map((heading) => <th key={heading} scope="col">{heading}</th>)}</tr></thead>}
        <tbody>{rows.map(([first, ...cells], index) => (
          <tr key={index}>
            {first ? <th scope="row"><RichText text={first} /></th> : <td />}
            {cells.map((cell, column) => <td key={column}><RichText text={cell} /></td>)}
          </tr>
        ))}</tbody>
      </table>
      {worksheet && <p className={styles.screenOnly}>Use this space for notes on your printed copy.</p>}
    </div>
  );
}

function Worksheet({ title, headers, labels }) {
  return <Table label={title} headers={headers} worksheet
    rows={labels.map((label) => [label, ...Array(headers.length - 1).fill("")])} />;
}

function Prompts({ entries }) {
  return <ul className={styles.prompts}>{entries.map((entry) => <li key={entry}>{entry}</li>)}</ul>;
}

function ActionPlan({ pairs }) {
  return (
    <aside className={styles.plan} aria-label="If-then plan">
      <h3>Your if-then plan</h3>
      <ul>
        {pairs.map(([condition, action]) => (
          <li key={condition}><strong>If</strong><span>{condition}</span><strong>Then</strong><span>{action}</span></li>
        ))}
      </ul>
    </aside>
  );
}

function Timeline({ stage, light = false }) {
  const active = data.STAGES.findIndex(({ key }) => key === stage.key);
  return (
    <ol className={styles.stages} data-light={light || undefined} aria-label="MBA journey">
      {data.STAGES.map(({ key, short }, index) => (
        <li key={key} aria-current={index === active ? "step" : undefined} data-past={index < active || undefined}>
          {index === active && <span className={styles.currentStage}>You are here</span>}
          <span className={styles.stageDot} aria-hidden="true">{light && index < active ? "✓" : ""}</span>
          {short}
        </li>
      ))}
    </ol>
  );
}

function ChapterBanner({ label, title, number }) {
  return (
    <header className={styles.chapterHeader}>
      <p>{label}</p>
      <h2>{title}</h2>
      {number && <span className={styles.chapterNumber} aria-hidden="true">{String(number).padStart(2, "0")}</span>}
    </header>
  );
}

function Chapter({ number, children }) {
  const chapter = data.CHAPTERS[number];
  return (
    <section id={`transition-chapter-${number}`} className={styles.chapter} data-chapter={number}>
      <ChapterBanner label={`Chapter ${number} of 8`} title={chapter.title} number={number} />
      <div className={styles.topics}>
        <strong>In this chapter</strong>
        <ul>{chapter.pills.map((topic) => <li key={topic}>{topic}</li>)}</ul>
      </div>
      {children}
      <ActionPlan pairs={data.CHAPTER_IFTHEN[number]} />
    </section>
  );
}

function ProfileNotes({ answers, hasWork }) {
  const [record, advice] = profile.ACAD[answers.acad];
  const industry = profile.IND[answers.industry];
  const role = profile.ROLE[answers.role];
  return (
    <>
      <h3>Personalised profile notes</h3>
      <p><strong>{record}.</strong> {advice}</p>
      {answers.gradstatus === "final" && <p>Check when each school requires final marks and be ready to describe what you’ve done beyond coursework.</p>}
      {answers.gradstatus === "older" && <p>Use examples from your work and recent learning to show how your skills have developed since graduation.</p>}
      {answers.flags.length > 0 && (
        <List items={answers.flags.map((key) => {
          const [label, note] = profile.FLAGS[key];
          return `**${label}.** ${note}`;
        })} />
      )}
      {hasWork && (
        <>
          <h4>Work experience</h4>
          <List items={[
            `**${industry[0]}.** ${industry[1]}`,
            `**${role[0]}.** ${role[1]}`,
            profile.LEADTXT[answers.lead], profile.EMPLTXT[answers.empl], profile.SWITCHTXT[answers.career],
          ]} />
          <blockquote className={styles.callout}>{industry[2]}</blockquote>
        </>
      )}
    </>
  );
}

export default function GuideResult({ answers, isSample }) {
  const stage = data.STAGES.find(({ key }) => key === answers.stage);
  const background = data.BACKGROUND[answers.background];
  const work = data.WORKEX[answers.workex];
  const hasWork = answers.workex !== "none";
  const [band, scoreAdvice] = data.SCORE_BANDS[answers.band];
  const exams = data.EXAM_ORDER.filter((key) => answers.exams.includes(key)).map((key) => data.EXAMS[key]);
  const interests = answers.interests.map((key) => data.INTERESTS[key]);
  const earlyStage = ["awaiting", "results"].includes(answers.stage);
  const generatedOn = new Intl.DateTimeFormat("en-GB", { dateStyle: "long" }).format(new Date());
  const contents = [
    ["transition-start", "Where you are now"],
    ...Object.entries(data.CHAPTERS).map(([number, chapter]) => [`transition-chapter-${number}`, chapter.title]),
    ["transition-exams", "Exams at a glance"],
    ["transition-glossary", "Glossary"],
  ];

  return (
    <article className={styles.document} aria-labelledby="transition-guide-title">
      <div className={styles.coverPage}>
        <header className={styles.cover}>
          <p className={styles.coverBrand}>
            <img src="/brand/tile-light.svg" width={36} height={36} alt="" />
            PeerSupport{isSample && " · Sample"}
          </p>
          <div>
            <h2 id="transition-guide-title">The MBA<br />Transition<br />Guide</h2>
            <p className={styles.coverSubtitle}>A personalised guide from your last entrance exam to your first day at B-school.</p>
          </div>
          <Timeline stage={stage} light />
        </header>
        <div className={styles.prepared}>
          <p>Prepared for</p>
          <strong>{answers.name}</strong>
          <span>{generatedOn}</span>
          <span className={styles.stageBadge}>{stage.label}</span>
        </div>
        <p className={styles.coverNote}>Personalised from your answers. Verify dates and criteria with official sources.</p>
      </div>
      <nav className={styles.contents} aria-label="Guide contents">
        <h2>Contents</h2>
        <ul>{contents.map(([id, title]) => (
          <li key={id}><a href={`#${id}`}><span>{title}</span><span aria-hidden="true" className={styles.leader} /></a></li>
        ))}</ul>
      </nav>

      <section id="transition-start" className={styles.chapter} data-print-section="">
        <ChapterBanner label="Your starting point" title="Where you are now" />
        <p className={styles.lead}>{stage.headline}</p>
        <Timeline stage={stage} />
        <Table label="Your profile at a glance" rows={[
          ["Stage", stage.label], ["Education", `${background.label} · ${profile.GRAD[answers.gradstatus]}`],
          ["Academic record", profile.ACAD[answers.acad][0]], ["Work experience", work.label],
          ["Score position", band], ["Exams", exams.map(({ name }) => name).join(", ") || "Not specified"],
          ["Career interests", interests.map(({ label }) => label).join(", ") || "Undecided"],
        ]} />
        <h3>Your priorities this week</h3>
        <List items={stage.actions} ordered />
        <aside className={styles.callout}><h3>Watch for this at your stage</h3><p>{stage.trap}</p></aside>
        <ActionPlan pairs={data.STAGE_IFTHEN[stage.key]} />
        <h3>Start with these chapters</h3>
        <ul className={styles.bullets}>{stage.focus.map((number) => (
          <li key={number}><a href={`#transition-chapter-${number}`}>{data.CHAPTERS[number].title}</a></li>
        ))}</ul>
      </section>

      <Chapter number={1}>
        <Paragraph text={documents.intro} />
        <h3>{documents.kit_title}</h3><List items={documents.kit} checklist />
        <Paragraph text={documents.kit_note} />
        <h3>{documents.debrief_title}</h3><Paragraph text={documents.debrief_text} />
        <Prompts entries={documents.debrief_prompts} />
        <Paragraph text={documents.estimate} /><Paragraph text={documents.next_exam} />
      </Chapter>

      <Chapter number={2}>
        <aside className={styles.callout}><h3>{band}</h3><Paragraph text={scoreAdvice} /></aside>
        <h3>How to read your results</h3>
        <List items={[
          "Check the programme’s overall and sectional requirements.",
          "Check whether the programme uses a raw score, scaled score or percentile.",
          "Confirm that your score is valid for this intake.",
        ]} />
        {exams.length > 0 && (
          <Table label="Your chosen exams" headers={["Exam", "What to verify"]}
            rows={exams.map(({ name, check }) => [name, check])} />
        )}
        {(earlyStage || exams.length > 1) && <><h3>Using multiple scores</h3><List items={data.MULTI_EXAM_RULES} ordered /></>}
        {(earlyStage || ["low", "mid"].includes(answers.band)) && <><h3>If a result falls short</h3><Paragraph text={data.RETAKE_TEXT} /></>}
      </Chapter>

      <Chapter number={3}>
        <Paragraph text={shortlist.intro} />
        <h3>{shortlist.criteria_title}</h3><List items={shortlist.criteria} />
        <h3>{shortlist.tiers_title}</h3><List items={shortlist.tiers} />
        <Paragraph text={shortlist.selection_note} />
        {interests.length > 0 && (
          <p>For {interests.map(({ label }) => label.toLowerCase()).join(", ")}, compare relevant electives, student clubs and the roles graduates accepted.</p>
        )}
        <Paragraph text={shortlist.tip} />
        <h3>School list worksheet</h3>
        <Worksheet title="School list worksheet" headers={["School and programme", "Exam and score", "Tier", "Deadline", "Status"]} labels={Array(6).fill("")} />
      </Chapter>

      <Chapter number={4}>
        <Paragraph text={interviewStory.intro} />
        <h3>{interviewStory.structure_title}</h3><List items={interviewStory.structure} ordered />
        <blockquote className={styles.callout}><RichText text={interviewStory.proof} /></blockquote>
        <Paragraph text={interviewStory.goals_note} />
        <h3>{background.label}</h3>
        <Paragraph text={background.strengths} /><Paragraph text={background.watch} /><Paragraph text={background.story} />
        <List items={background.questions} />
        <h3>{work.label}</h3><Paragraph text={work.text} /><List items={work.actions} /><List items={work.questions} />
        <ProfileNotes answers={answers} hasWork={hasWork} />
        <h3>{interviewStory.worksheet_title}</h3><Prompts entries={interviewStory.worksheet_prompts} />
      </Chapter>

      <Chapter number={5}>
        <Paragraph text={interview.intro} />
        <h3>{interview.wat_title}</h3><List items={interview.wat} />
        <h3>{interview.gd_title}</h3><Paragraph text={interview.gd_text} />
        <h4>What to practise</h4><List items={interview.gd_do} />
        <h4>What to avoid</h4><List items={interview.gd_avoid} />
        <h3>{interview.pi_title}</h3><Paragraph text={interview.pi_text} /><List items={interview.pi_tips} />
        <aside className={styles.callout}><Paragraph text={data.REFRAME} /></aside>
        <h3>{interview.current_title}</h3><Paragraph text={interview.current_text} />
        {interests.map(({ label, roles, interview: questions }) => (
          <Fragment key={label}><h3>{label} interview practice</h3><p>Typical roles: {roles}</p><List items={questions} /></Fragment>
        ))}
        <h3>{interview.mock_title}</h3><Table label={interview.mock_title} rows={interview.mock_rows} />
        <h3>Interview day checklist</h3><List items={interview.day_checklist} checklist />
      </Chapter>

      <Chapter number={6}>
        <Paragraph text={offers.intro} />
        <h3>{offers.matrix_title}</h3><Paragraph text={offers.matrix_text} />
        <Worksheet title={offers.matrix_title} headers={["Criterion", "Weight (1–10)", "Option A", "Option B", "Option C", "Option D"]} labels={offers.matrix_criteria} />
        <h3>{offers.cost_title}</h3>
        <Worksheet title={offers.cost_title} headers={["Cost item", "Option A", "Option B", "Option C"]} labels={offers.cost_rows.map(([label]) => label)} />
        <h3>{offers.wait_title}</h3><List items={offers.wait} />
        <h3>{offers.planb_title}</h3><List items={offers.planb} />
      </Chapter>

      <Chapter number={7}>
        <Paragraph text={joining.intro} />
        <h3>{joining.plan_title}</h3><Table label={joining.plan_title} headers={["Time available", "What to do"]} rows={joining.plan_rows} />
        <h3>Foundations for your background</h3><List items={background.prep} ordered />
        {interests.map(({ label, pre, read }) => (
          <Fragment key={label}><h3>Preparing for {label.toLowerCase()}</h3><List items={pre} /><p>Suggested reading: {read}</p></Fragment>
        ))}
        <h3>{joining.logistics_title}</h3><List items={joining.logistics} checklist />
        <aside className={styles.callout}><Paragraph text={joining.wellbeing} /></aside>
        <h3>{joining.reading_title}</h3><List items={joining.reading} />
      </Chapter>

      <Chapter number={8}>
        <Paragraph text={firstMonth.intro} />
        <h3>{firstMonth.day1_title}</h3><List items={firstMonth.day1} checklist />
        <h3>{firstMonth.month_title}</h3><Table label={firstMonth.month_title} rows={firstMonth.month} />
        <h3>{firstMonth.mistakes_title}</h3><List items={firstMonth.mistakes} />
        {interests.length > 0 && (
          <><h3>First-term goals for your interests</h3>
            <List items={interests.map(({ label, firstterm }) => `**${label}.** ${firstterm}`)} />
          </>
        )}
        <Paragraph text={firstMonth.closing} />
      </Chapter>

      <section id="transition-exams" className={styles.chapter} data-print-section="">
        <ChapterBanner label="Appendix A" title="Exams at a glance" />
        <Paragraph text={data.SOURCES_NOTE} />
        <Table label="Exams at a glance" headers={["Exam", "Used for", "What to verify"]}
          rows={data.EXAM_ORDER.filter((key) => key !== "other").map((key) => {
            const { name, used, check } = data.EXAMS[key];
            return [name, used, check];
          })} />
      </section>
      <section id="transition-glossary" className={styles.chapter} data-print-section="">
        <ChapterBanner label="Appendix B" title="Glossary" />
        <Table label="Glossary" rows={data.GLOSSARY} />
      </section>
    </article>
  );
}
