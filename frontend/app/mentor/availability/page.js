"use client";

import { useState } from "react";
import { CalendarDays, Settings } from "lucide-react";
import ServicesSection from "./ServicesSection";
import AvailabilityCalendar from "../../../components/mentor/v2/AvailabilityCalendar";
import WorkspacePageHeader from "../../../components/shared/WorkspacePageHeader";
import styles from "../../../components/shared/Workspace.module.css";

const VIEWS = [
  { id: "services", label: "Services", icon: Settings },
  { id: "availability", label: "Availability", icon: CalendarDays },
];

export default function MentorAvailabilityPage() {
  const [view, setView] = useState("services");

  return (
    <div className={styles.page}>
      <WorkspacePageHeader title="Availability" description="Manage bookable services and choose when mentees can schedule a session." />
      <div className={styles.switcher} role="group" aria-label="Availability views">
        {VIEWS.map(({ id, label, icon: Icon }) => (
          <button type="button" key={id} aria-pressed={view === id} onClick={() => setView(id)}>
            <Icon size={17} aria-hidden="true" /> {label}
          </button>
        ))}
      </div>
      {view === "services" ? <ServicesSection /> : <AvailabilityCalendar />}
    </div>
  );
}
