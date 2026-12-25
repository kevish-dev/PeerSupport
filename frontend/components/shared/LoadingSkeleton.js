"use client";

import { useRef } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import workspace from "./Workspace.module.css";
import styles from "./LoadingSkeleton.module.css";

gsap.registerPlugin(useGSAP);

const repeat = (count, render) => Array.from({ length: count }, (_, index) => render(index));

function Bar({ width = "100%", height = ".8rem" }) {
  return <span className={styles.bar} style={{ width, height }} />;
}

function Copy({ short = false }) {
  return (
    <div className={styles.copy}>
      <Bar width="60%" height="1.05rem" />
      {!short && <Bar />}
      <Bar width="78%" />
    </div>
  );
}

function Identity() {
  return <div className={styles.row}><span className={styles.avatar} /><Copy short /></div>;
}

function Rows({ count = 3, table = false }) {
  return repeat(count, i => (
    <div className={styles.row} key={i}>
      <Identity />
      {table && <div className={styles.columns}><Bar width="65%" /><Bar width="50%" /></div>}
      <Bar width="18%" height="2rem" />
    </div>
  ));
}

function Panel({ children }) {
  return <div className={styles.panel}>{children}</div>;
}

function Fields({ count = 4 }) {
  return (
    <div className={styles.fields}>
      {repeat(count, i => <div key={i} className={styles.copy}><Bar width="42%" /><Bar height="2.8rem" /></div>)}
    </div>
  );
}

function Stats({ count = 4 }) {
  return (
    <div className={workspace.metricGrid}>
      {repeat(count, i => (
        <Panel key={i}><Bar width="1.25rem" height="1.25rem" /><Bar width="68%" /><Bar width="42%" height="1.65rem" /></Panel>
      ))}
    </div>
  );
}

function Chart() {
  return (
    <div className={styles.chart}>
      {[35, 56, 44, 74, 48, 67, 89, 61, 72, 90, 65, 80].map((height, i) =>
        <Bar key={i} height={height + "%"} />)}
    </div>
  );
}

function Calendar() {
  return (
    <Panel>
      <div className={styles.row}><Bar width="2rem" height="2rem" /><Bar width="28%" height="1.4rem" /><Bar width="2rem" height="2rem" /></div>
      <div className={styles.calendar}>
        {repeat(42, i => <Bar key={i} height={i < 7 ? "1.4rem" : "clamp(2.6rem, 6vw, 5.4rem)"} />)}
      </div>
    </Panel>
  );
}

function CardGrid({ gridClass, count = 6, kind }) {
  return (
    <div className={gridClass || workspace.directoryCards}>
      {repeat(count, i => (
        <Panel key={i}>
          {kind === "blogs" && <div className={styles.cover} />}
          {kind === "offerings" && <Bar width="55%" height="1.35rem" />}
          {(kind === "mentors" || kind === "reviews") && <Identity />}
          <Copy />
          {kind === "mentors" && <><Bar width="75%" height="1.4rem" /><Copy short /></>}
          <div className={styles.row}><Bar width="34%" /><Bar width="27%" /></div>
        </Panel>
      ))}
    </div>
  );
}

function Layout({ kind, count, gridClass }) {
  switch (kind) {
    case "line": return <Bar width="min(12rem, 70%)" height="1rem" />;
    case "heading": return <><Bar width="min(75%, 26rem)" height="2.2rem" /><Bar width="min(90%, 34rem)" /></>;
    case "nav": return <div className={styles.row}><Bar width="9rem" height="2rem" /><div className={styles.columns}><Bar /><Bar /><Bar /></div><Bar width="5rem" height="2.5rem" /></div>;
    case "news": return <CardGrid kind="news" count={3} />;
    case "blogs": return <CardGrid kind="blogs" count={count} gridClass={gridClass || styles.blogGrid} />;
    case "mentors":
    case "reviews": return <CardGrid kind={kind} gridClass={gridClass} count={count} />;
    case "summary": return <Identity />;
    case "metrics": return <Stats count={count} />;
    case "dashboard": return <><Stats count={count} /><Layout kind="overview" /></>;
    case "overview": return (
      <div className={workspace.menteeHomeGrid}>
        <Panel><Bar width="45%" height="1.25rem" /><Rows /></Panel>
        <Panel><Bar width="68%" height="1.25rem" /><Rows /></Panel>
      </div>
    );
    case "support": return (
      <div className={workspace.ticketGrid}>
        <Panel><Bar height="2.75rem" /><Rows /></Panel>
        <Panel><Identity /><Copy /><Copy short /><Bar height="5rem" /></Panel>
      </div>
    );
    case "analytics": return <><Stats count={count} /><Panel><Copy short /><Chart /></Panel></>;
    case "finance": return <><Stats /><Panel><Fields count={2} /><Rows table /></Panel></>;
    case "chart": return <Chart />;
    case "calendar": return <Calendar />;
    case "bookings": return <div className={workspace.menteeHomeGrid}><Calendar /><Layout kind="sessions" /></div>;
    case "slots": return <div className={workspace.workspaceSummary}>{repeat(count || 6, i => <Bar key={i} height="2.75rem" />)}</div>;
    case "onboarding": return <div className={styles.setup}><Layout kind="heading" /><Bar height=".5rem" /><Panel><Copy short /><Fields count={6} /><Bar width="32%" height="2.75rem" /></Panel></div>;
    case "profile": return (
      <div className={workspace.profileGrid}>
        <Panel><span className={styles.portrait} /><Copy short /><Bar height="2.6rem" /></Panel>
        <Panel><Copy short /><Fields count={6} /><Bar height="6rem" /></Panel>
      </div>
    );
    case "person": return <><Panel><Identity /><Copy /></Panel><Layout kind="overview" /></>;
    case "form": return <Panel><Copy short /><Fields count={count} /><Bar width="40%" height="2.75rem" /></Panel>;
    case "signin": return <Panel><Layout kind="heading" /><Bar height="2.8rem" /><Copy short /><Bar height="2.8rem" /><Bar height="2.8rem" /></Panel>;
    case "signup": return <Panel><Layout kind="heading" /><Layout kind="slots" count={2} /><Bar height="2.8rem" /><Fields /><Bar height="2.8rem" /></Panel>;
    case "auth": return <div className={styles.auth}><Layout kind="signin" /><div className={styles.photos}>{repeat(3, i => <Bar key={i} height="76svh" />)}</div></div>;
    case "article": return <div className={styles.hero}><Bar width="28%" /><Bar width="76%" height="3rem" /><Bar width="52%" height="3rem" /><Bar width="34%" /></div>;
    case "home": return <div className={styles.auth}><Layout kind="heading" /><Bar height="18rem" /></div>;
    case "directory": return <><Bar height="3.2rem" /><div className={workspace.directoryLayout}><div className={workspace.directoryFilters}><Panel><Fields /></Panel></div><CardGrid kind="mentors" /></div></>;
    case "booking": return <><Panel><Identity /></Panel><Layout kind="services" /></>;
    case "offerings": return (
      <>
        <div className={styles.row}><Bar width="38%" height="1.25rem" /><Bar width="8rem" height="2.75rem" /></div>
        <CardGrid kind="offerings" count={3} gridClass={workspace.serviceGrid} />
      </>
    );
    case "services": return <><Panel><Copy short /></Panel><Panel><Copy short /><Layout kind="slots" /></Panel><Panel><Copy short /></Panel></>;
    case "sessions": return repeat(count || 3, i => <Panel key={i}><Identity /><Bar width="72%" /><div className={styles.row}><Bar width="45%" height="2.5rem" /><Bar width="45%" height="2.5rem" /></div></Panel>);
    case "faq": return repeat(count || 5, i => <Panel key={i}><div className={styles.row}><Bar width={i % 2 ? "60%" : "76%"} /><Bar width="1rem" height="1rem" /></div></Panel>);
    case "table": return <Rows table count={count || 5} />;
    case "rows": return <Rows count={count} />;
    case "details": return <><Identity /><Copy /><Copy short /></>;
    case "call": return (
      <>
        <div className={styles.fields}><Panel><Identity /></Panel><Panel><Identity /></Panel></div>
        <Bar width="80%" />
        <div className={styles.row}><Bar width="45%" height="2.75rem" /><Bar width="45%" height="2.75rem" /></div>
      </>
    );
    case "reading": return <><Copy /><Copy /><Bar width="50%" height="1.65rem" /><Copy /><Copy /></>;
    default: return <Copy />;
  }
}

export default function LoadingSkeleton({ kind, label = "Loading content", count, gridClass, className = "" }) {
  const root = useRef(null);

  useGSAP(() => {
    const media = gsap.matchMedia();
    media.add("screen and (prefers-reduced-motion: no-preference)", () => {
      const panels = root.current.getElementsByClassName(styles.panel);
      const items = Array.from(panels.length > 1 ? panels : root.current.firstElementChild.children);
      gsap.fromTo(items, { opacity: 0.58 }, {
        opacity: 1, duration: 0.9, stagger: { amount: 0.24 },
        ease: "sine.inOut", repeat: -1, yoyo: true,
      });
    });
    return () => media.revert();
  }, { scope: root, dependencies: [kind, count], revertOnUpdate: true });

  return (
    <div ref={root} className={`${styles.root} ${className}`} role="status" data-skeleton={kind}>
      <div className={styles.stack} aria-hidden="true">
        <Layout kind={kind} count={count} gridClass={gridClass} />
      </div>
      <span className="sr-only">{label}</span>
    </div>
  );
}
