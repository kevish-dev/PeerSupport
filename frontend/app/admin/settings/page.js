"use client";

import { useState } from "react";
import { Tabs } from "../../../components/ui/kit";
import MaintenanceSettings from "../../../components/admin/MaintenanceSettings";
import NotificationSettings from "../../../components/admin/NotificationSettings";
import MentorVerificationSettings from "../../../components/admin/MentorVerificationSettings";
import PayoutSettings from "../../../components/admin/PayoutSettings";
import StaffActivityLog from "../../../components/admin/StaffActivityLog";

const SECTIONS = [
  { label: "Read-only maintenance", value: "maintenance" },
  { label: "Email notifications", value: "notifications" },
  { label: "Mentor verification", value: "verification" },
  { label: "Payout approval", value: "payouts" },
  { label: "Activity log", value: "activity" },
];

export default function AdminSettingsPage() {
  const [section, setSection] = useState("maintenance");
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
      <Tabs tabs={SECTIONS} value={section} onChange={setSection} className="overflow-x-auto" />
      {section === "maintenance" && <MaintenanceSettings />}
      {section === "notifications" && <NotificationSettings />}
      {section === "verification" && <MentorVerificationSettings />}
      {section === "payouts" && <PayoutSettings />}
      {section === "activity" && <StaffActivityLog />}
    </div>
  );
}
