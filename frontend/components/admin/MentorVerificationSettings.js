"use client";

import LoadingSkeleton from "../shared/LoadingSkeleton";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { adminApi } from "../../lib/api";
import { useMaintenanceStore } from "../../store/useMaintenanceStore";
import { Card } from "../ui/kit";

export default function MentorVerificationSettings() {
  const [enabled, setEnabled] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const maintenance = useMaintenanceStore((state) => state.status?.active);

  useEffect(() => {
    let current = true;
    adminApi.getMentorVerificationSettings()
      .then(({ data }) => { if (current) setEnabled(data.autoApproveNewMentors); })
      .catch((error) => { if (current) setError(error.message); });
    return () => { current = false; };
  }, []);

  async function toggle(value) {
    setError("");
    setSaving(true);
    try {
      const { data } = await adminApi.setMentorAutoApproval(value);
      setEnabled(data.autoApproveNewMentors);
      toast.success(data.autoApproveNewMentors ? "Mentor auto-approval enabled" : "Manual mentor approval enabled");
    } catch (error) {
      setError(error.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="space-y-4 p-5 text-gray-900 sm:p-6">
      <h2 className="text-lg font-bold">Mentor verification</h2>
      <label className="flex items-start justify-between gap-5 rounded-lg border border-gray-200 p-4">
        <span>
          <span className="block text-sm font-semibold">Automatically approve new mentors</span>
          <span id="mentor-auto-approval-description" className="mt-1 block max-w-xl text-sm text-gray-600">
            New mentor accounts skip manual approval. Mentors still complete their profiles before they appear in the directory.
          </span>
        </span>
        <span className="relative shrink-0">
          <input type="checkbox" role="switch" className="peer sr-only" checked={enabled === true}
            aria-label="Automatically approve new mentors"
            aria-describedby="mentor-auto-approval-description"
            disabled={enabled === null || saving || maintenance}
            onChange={(event) => toggle(event.target.checked)} />
          <span aria-hidden="true"
            className="block h-6 w-11 rounded-full bg-gray-300 transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:transition-transform peer-checked:bg-indigo-600 peer-checked:after:translate-x-5 peer-focus-visible:ring-2 peer-focus-visible:ring-indigo-500 peer-focus-visible:ring-offset-2 peer-disabled:opacity-50"
          />
        </span>
      </label>
      {enabled === null && !error ? (
        <LoadingSkeleton kind="line" label="Loading approval settings" />
      ) : (
        <p role="status" className="text-sm text-gray-600">
          {saving ? "Saving…" : enabled === true ? "Automatic approval is on." :
            enabled === false ? "Manual approval is on." : "Approval settings are unavailable."}
        </p>
      )}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    </Card>
  );
}
