"use client";

import LoadingSkeleton from "../shared/LoadingSkeleton";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { adminApi } from "../../lib/api";
import { useMaintenanceStore } from "../../store/useMaintenanceStore";
import { Badge, Button, Card, Field, Input, Select, Textarea, formatDateTime } from "../ui/kit";

const DEFAULT_MESSAGE = "PeerSupport is undergoing maintenance. New bookings and payments are temporarily paused. Existing sessions and customer support are available.";

export default function MaintenanceSettings() {
  const status = useMaintenanceStore((state) => state.status);
  const setStatus = useMaintenanceStore((state) => state.setStatus);
  const [when, setWhen] = useState("now");
  const [message, setMessage] = useState(DEFAULT_MESSAGE);
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    adminApi.getMaintenance().then(({ data }) => setStatus(data)).catch((error) => setError(error.message));
  }, [setStatus]);

  async function start(event) {
    event.preventDefault();
    if (when === "now" && !globalThis.confirm("Start read-only maintenance now? New bookings, payments, and account edits will pause.")) return;
    setError("");
    setSaving(true);
    try {
      const { data } = await adminApi.startMaintenance({
        message,
        ...(when === "later" && { startsAt: new Date(startsAt).toISOString() }),
        ...(endsAt && { endsAt: new Date(endsAt).toISOString() }),
      });
      setStatus(data);
      toast.success(data.active ? "Read-only maintenance started" : "Maintenance scheduled");
    } catch (error) {
      setError(error.message);
    } finally {
      setSaving(false);
    }
  }

  async function stop() {
    setError("");
    setSaving(true);
    try {
      const { data } = await adminApi.stopMaintenance(status.window.id);
      setStatus(data);
      toast.success(status.active ? "Read-only maintenance ended" : "Schedule cancelled");
    } catch (error) {
      setError(error.message);
    } finally {
      setSaving(false);
    }
  }

  if (!status && !error) return <LoadingSkeleton kind="form" label="Loading maintenance settings" />;

  return (
    <Card className="space-y-4 p-5 text-gray-900 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">Maintenance window</h2>
        {status && <Badge tone={status.window ? "warning" : "success"}>
          {status.active ? "Read-only active" : status.window ? "Scheduled" : "Normal operation"}
        </Badge>}
      </div>
      <p className="max-w-2xl text-sm text-gray-600">
        Pause new bookings, payments, refunds, payouts, and account edits. Confirmed sessions, payment verification, and customer support stay available.
      </p>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {status?.window ? (
        <div className="space-y-4">
          <p className="rounded-lg bg-amber-50 p-4 text-sm text-amber-950">{status.window.message}</p>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div><dt className="font-semibold">Start</dt><dd>{formatDateTime(status.window.startsAt)}</dd></div>
            <div><dt className="font-semibold">End</dt><dd>{status.window.endsAt ? formatDateTime(status.window.endsAt) : "Ends manually"}</dd></div>
          </dl>
          <Button loading={saving} onClick={stop}>{status.active ? "End maintenance" : "Cancel schedule"}</Button>
        </div>
      ) : status && (
        <form className="space-y-4" onSubmit={start}>
          <Field label="Start">
            <Select value={when} onChange={(event) => setWhen(event.target.value)}>
              <option value="now">Start now</option>
              <option value="later">Schedule a start</option>
            </Select>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            {when === "later" && <Field label="Start date and time" required>
              <Input required type="datetime-local" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} />
            </Field>}
            <Field label="End date and time" hint="Leave blank to end maintenance manually. Times use your local timezone.">
              <Input type="datetime-local" value={endsAt} onChange={(event) => setEndsAt(event.target.value)} />
            </Field>
          </div>
          <Field label="Customer message" required>
            <Textarea required rows={3} maxLength={400} value={message} onChange={(event) => setMessage(event.target.value)} />
          </Field>
          <Button type="submit" loading={saving}>{when === "later" ? "Schedule maintenance" : "Start read-only mode"}</Button>
        </form>
      )}
    </Card>
  );
}
