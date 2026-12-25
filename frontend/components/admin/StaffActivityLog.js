"use client";

import LoadingSkeleton from "../shared/LoadingSkeleton";
import { useEffect, useState } from "react";
import { adminApi } from "../../lib/api";
import { ROLE_LABELS, isStaff } from "../../lib/staffRoles";
import { Badge, Button, Card, Field, Input, Select, formatDateTime } from "../ui/kit";

const EMPTY_FILTERS = { search: "", role: "", outcome: "", from: "", to: "" };
const OUTCOMES = {
  SUCCEEDED: { label: "Completed", tone: "success" },
  FAILED: { label: "Request failed", tone: "danger" },
  STARTED: { label: "Outcome unconfirmed", tone: "warning" },
};

function humanize(value) {
  const words = value.replace(/([a-z])([A-Z])/g, "$1 $2").replaceAll("_", " ").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function localDay(value, next = false) {
  if (!value) return undefined;
  const date = new Date(`${value}T00:00:00`);
  if (next) date.setDate(date.getDate() + 1);
  return date.toISOString();
}

export default function StaffActivityLog() {
  const [draft, setDraft] = useState(EMPTY_FILTERS);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let current = true;
    setLoading(true);
    setError("");
    adminApi.listStaffAudit({
      page, limit: 25, search: filters.search, role: filters.role, outcome: filters.outcome,
      from: localDay(filters.from), to: localDay(filters.to, true),
    }).then(({ data }) => {
      if (current) setResult(data);
    }).catch((error) => {
      if (current) setError(error.message);
    }).finally(() => {
      if (current) setLoading(false);
    });
    return () => { current = false; };
  }, [filters, page, refresh]);

  function setField(event) {
    setDraft({ ...draft, [event.target.name]: event.target.value });
  }

  function search(event) {
    event.preventDefault();
    setPage(1);
    setFilters(draft);
    setRefresh((value) => value + 1);
  }

  return (
    <Card className="space-y-5 p-5 text-gray-900 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Staff activity log</h2>
          <p className="mt-1 text-sm text-gray-600">Review staff account activity and changes across the platform.</p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => setRefresh((value) => value + 1)} disabled={loading}>
          Refresh
        </Button>
      </div>
      <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" onSubmit={search}>
        <Field label="Search activity">
          <Input name="search" type="search" value={draft.search} onChange={setField}
            maxLength={120} placeholder="Staff name, action, or record ID" />
        </Field>
        <Field label="Staff role">
          <Select name="role" value={draft.role} onChange={setField}>
            <option value="">All staff roles</option>
            {Object.entries(ROLE_LABELS).filter(([role]) => isStaff(role)).map(([role, label]) =>
              <option key={role} value={role}>{label}</option>)}
          </Select>
        </Field>
        <Field label="Outcome">
          <Select name="outcome" value={draft.outcome} onChange={setField}>
            <option value="">All outcomes</option>
            {Object.entries(OUTCOMES).map(([value, { label }]) =>
              <option key={value} value={value}>{label}</option>)}
          </Select>
        </Field>
        <Field label="From">
          <Input name="from" type="date" max={draft.to || undefined} value={draft.from} onChange={setField} />
        </Field>
        <Field label="Through">
          <Input name="to" type="date" min={draft.from || undefined} value={draft.to} onChange={setField} />
        </Field>
        <div className="flex items-end gap-2">
          <Button type="submit">Apply filters</Button>
          <Button type="button" variant="ghost" onClick={() => {
            setPage(1);
            setDraft(EMPTY_FILTERS);
            setFilters(EMPTY_FILTERS);
          }}>Clear</Button>
        </div>
      </form>
      {loading && <LoadingSkeleton kind="table" label="Loading activity" />}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {!loading && !error && result && (
        result.records.length ? (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b bg-gray-50 text-xs text-gray-600">
                  <tr>
                    <th className="p-3">Time</th>
                    <th className="p-3">Staff member</th>
                    <th className="p-3">Action</th>
                    <th className="p-3">Record</th>
                    <th className="p-3">Outcome</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {result.records.map((entry) => <AuditRow key={entry.id} entry={entry} />)}
                </tbody>
              </table>
            </div>
            {result.pagination.totalPages > 1 && (
              <nav aria-label="Activity log pages" className="flex flex-wrap items-center justify-between gap-3">
                <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
                <span className="text-sm text-gray-600">Page {page} of {result.pagination.totalPages}</span>
                <Button variant="secondary" size="sm" disabled={page >= result.pagination.totalPages} onClick={() => setPage(page + 1)}>Next</Button>
              </nav>
            )}
          </>
        ) : <p className="text-sm text-gray-600">No staff activity matches these filters.</p>
      )}
    </Card>
  );
}

function AuditRow({ entry }) {
  const outcome = OUTCOMES[entry.outcome];
  const details = Object.entries(entry.details || {});
  return (
    <tr className="align-top">
      <td className="whitespace-nowrap p-3 text-gray-600">{formatDateTime(entry.createdAt)}</td>
      <td className="p-3">
        <span className="block font-medium">{entry.actorName || "Unknown staff member"}</span>
        <span className="text-xs text-gray-600" title={entry.actorId}>{ROLE_LABELS[entry.actorRole] || "Role unavailable"}</span>
      </td>
      <td className="min-w-44 p-3">
        <span className="font-medium">{humanize(entry.action)}</span>
        {details.length > 0 && <details className="mt-1">
          <summary className="cursor-pointer text-xs text-indigo-700">View details</summary>
          <dl className="mt-2 space-y-1 text-xs text-gray-700">
            {details.map(([key, value]) => <Detail key={key} label={humanize(key)} value={value} />)}
          </dl>
        </details>}
      </td>
      <td className="min-w-36 p-3">
        <span className="block">{entry.targetType || "Record"}</span>
        {entry.targetId && <span className="break-all font-mono text-xs text-gray-600">{entry.targetId}</span>}
      </td>
      <td className="whitespace-nowrap p-3">
        <Badge tone={outcome.tone}>{outcome.label}</Badge>
        {entry.outcome === "FAILED" && entry.httpStatus &&
          <span className="mt-1 block text-xs text-gray-600">HTTP {entry.httpStatus}</span>}
      </td>
    </tr>
  );
}

function Detail({ label, value }) {
  return (
    <div>
      <dt className="font-semibold">{label}</dt>
      {value && typeof value === "object" && !Array.isArray(value) ? (
        <dd className="pl-2">
          <dl>{Object.entries(value).map(([field, item]) => <Detail key={field} label={humanize(field)} value={item} />)}</dl>
        </dd>
      ) : (
        <dd className="break-all">{value === null ? "None" : Array.isArray(value) ? value.join(", ") || "None" : String(value)}</dd>
      )}
    </div>
  );
}
