"use client";

import LoadingSkeleton from "../shared/LoadingSkeleton";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { adminApi } from "../../lib/api";
import { ROLE_LABELS, isStaff } from "../../lib/staffRoles";
import { Badge, Button, Card, Checkbox, Field, Input, Select, formatDateTime } from "../ui/kit";

export default function NotificationSettings() {
  const [rules, setRules] = useState([]);
  const [loadingRules, setLoadingRules] = useState(true);
  const [event, setEvent] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    adminApi.listEmailRules().then(({ data }) => {
      setRules(data);
      setEvent(data.find((rule) => !rule.required)?.event || "");
    }).catch((error) => setError(error.message)).finally(() => setLoadingRules(false));
  }, []);

  const selected = rules.find((rule) => rule.event === event);

  return (
    <div className="space-y-6">
      <Card className="space-y-5 p-5 text-gray-900 sm:p-6">
        <h2 className="text-lg font-bold">Email routing</h2>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        {loadingRules && <LoadingSkeleton kind="form" label="Loading email rules" />}
        {rules.length > 0 && <Field label="Event">
          <Select value={event} onChange={(e) => setEvent(e.target.value)}>
            {rules.map((rule) => <option key={rule.event} value={rule.event}>{rule.label}</option>)}
          </Select>
        </Field>}
        {selected && <RuleForm
          key={selected.event}
          rule={selected}
          onSaved={(updated) => setRules((current) => current.map((rule) => rule.event === updated.event ? updated : rule))}
        />}
      </Card>
      <EmailDeliveries labels={Object.fromEntries(rules.map(({ event, label }) => [event, label]))} />
    </div>
  );
}

function RuleForm({ rule, onSaved }) {
  const [enabled, setEnabled] = useState(rule.enabled);
  const [participants, setParticipants] = useState(rule.participants);
  const [roles, setRoles] = useState(rule.roles);
  const [recipients, setRecipients] = useState(rule.userIds.map((id) => ({ id })));
  const [search, setSearch] = useState("");
  const [matches, setMatches] = useState([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!rule.userIds.length) return;
    let current = true;
    adminApi.searchEmailRecipients({ ids: rule.userIds.join(","), global: rule.global })
      .then(({ data }) => {
        if (!current) return;
        setRecipients((existing) => existing.map((user) => data.find((record) => record.id === user.id) ?? user));
      })
      .catch((error) => { if (current) setError(error.message); });
    return () => { current = false; };
  }, [rule.global, rule.userIds]);

  useEffect(() => {
    if (search.trim().length < 2) return;
    let current = true;
    const timer = setTimeout(() => {
      adminApi.searchEmailRecipients({ search: search.trim(), global: rule.global })
        .then(({ data }) => { if (current) setMatches(data); })
        .catch((error) => { if (current) setError(error.message); });
    }, 300);
    return () => { current = false; clearTimeout(timer); };
  }, [rule.global, search]);

  async function save(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const { data } = await adminApi.updateEmailRule(rule.event, {
        enabled, participants, roles, userIds: recipients.map(({ id }) => id),
      });
      onSaved(data);
      toast.success("Email rule saved");
    } catch (error) {
      setError(error.message);
    } finally {
      setSaving(false);
    }
  }

  if (rule.required) return <p className="text-sm text-gray-600">Account invitations are security emails and always go to the invited user.</p>;

  return (
    <form className="space-y-4" onSubmit={save}>
      {rule.participantsRequired && <p className="text-sm text-gray-600">PeerSupport always emails the user for this event.</p>}
      <Checkbox label={rule.participantsRequired ? "Send additional staff copies" : "Send email for this event"}
        checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
      <fieldset disabled={!enabled} className="space-y-4 disabled:opacity-60">
        {!rule.global && !rule.participantsRequired && <Checkbox label="Email the event participants" checked={participants} onChange={(e) => setParticipants(e.target.checked)} />}
        <fieldset className="grid gap-2 sm:grid-cols-2">
          <legend className="mb-2 text-sm font-semibold">Additional recipient roles</legend>
          {Object.entries(ROLE_LABELS).filter(([role]) => rule.global || isStaff(role)).map(([role, label]) => (
            <Checkbox key={role} label={label} checked={roles.includes(role)}
              onChange={(e) => setRoles(e.target.checked ? [...roles, role] : roles.filter((value) => value !== role))} />
          ))}
        </fieldset>
        <Field label={rule.global ? "Specific users" : "Specific staff members"}
          hint={rule.global ? "Search active users by name or email." : "Additional staff receive a summary without private booking, payment, or ticket details."}>
          <Input type="search" value={search} onChange={(e) => { setMatches([]); setSearch(e.target.value); }}
            placeholder="Search by name or email" maxLength={100} />
        </Field>
        {matches.length > 0 && <ul className="divide-y rounded-lg border">
          {matches.map((user) => (
            <li key={user.id} className="flex items-center justify-between gap-3 p-3 text-sm">
              <span>{user.name} · {user.email}</span>
              <Button type="button" variant="secondary" size="sm"
                disabled={recipients.length >= 50 || recipients.some(({ id }) => id === user.id)}
                onClick={() => setRecipients([...recipients, user])}>Add</Button>
            </li>
          ))}
        </ul>}
        {recipients.length > 0 && <ul className="space-y-1 text-sm">
          {recipients.map((user) => <li key={user.id} className="flex items-center justify-between gap-3">
            <span>{user.name ? `${user.name} · ${user.email}` : "Previously selected recipient"}</span>
            <Button type="button" size="sm" variant="ghost" onClick={() => setRecipients(recipients.filter(({ id }) => id !== user.id))}>Remove</Button>
          </li>)}
        </ul>}
      </fieldset>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <Button type="submit" loading={saving}>Save rule</Button>
    </form>
  );
}

function EmailDeliveries({ labels }) {
  const [status, setStatus] = useState("");
  const [deliveries, setDeliveries] = useState(null);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let current = true;
    setError("");
    setDeliveries(null);
    adminApi.listEmailDeliveries({ status }).then(({ data }) => {
      if (current) setDeliveries(data);
    }).catch((error) => { if (current) setError(error.message); });
    return () => { current = false; };
  }, [status, refresh]);

  return (
    <Card className="space-y-4 p-5 text-gray-900 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">Recent email deliveries</h2>
        <div className="flex gap-2">
          <Select className="w-auto" aria-label="Delivery status" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option><option value="PENDING">Pending</option>
            <option value="SENT">Sent</option><option value="FAILED">Failed</option>
          </Select>
          <Button variant="secondary" size="sm" onClick={() => setRefresh(refresh + 1)}>Refresh</Button>
        </div>
      </div>
      {error ? <p role="alert" className="text-sm text-red-700">{error}</p> :
        deliveries === null ? <LoadingSkeleton kind="rows" label="Loading email deliveries" /> :
        deliveries.length === 0 ? <p className="text-sm text-gray-600">No email deliveries match this filter.</p> : (
          <ul className="divide-y">
            {deliveries.map((delivery) => <li className="space-y-1 py-3 text-sm" key={delivery.id}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong>{labels[delivery.event] || delivery.subject}</strong>
                <Badge tone={delivery.status === "FAILED" ? "danger" : delivery.status === "SENT" ? "success" : "warning"}>{delivery.status}</Badge>
              </div>
              <p className="text-gray-600">{delivery.recipient} · {formatDateTime(delivery.createdAt)} · Attempts {delivery.attempts}</p>
              {delivery.lastError && <p className="text-red-700">{delivery.lastError}</p>}
            </li>)}
          </ul>
        )}
    </Card>
  );
}
