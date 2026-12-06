"use client";

import { useState } from "react";
import { Tabs } from "../../../components/ui/kit";
import MaintenanceSettings from "../../../components/admin/MaintenanceSettings";
import NotificationSettings from "../../../components/admin/NotificationSettings";

const SECTIONS = [
  { label: "Read-only maintenance", value: "maintenance" },
  { label: "Email notifications", value: "notifications" },
];

export default function AdminSettingsPage() {
  const [section, setSection] = useState("maintenance");
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
      <Tabs tabs={SECTIONS} value={section} onChange={setSection} />
      {section === "maintenance" ? <MaintenanceSettings /> : <NotificationSettings />}
    </div>
  );
}
