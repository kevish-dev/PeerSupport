"use client";

import LoadingSkeleton from "../../../components/shared/LoadingSkeleton";
import { useEffect, useId, useRef, useState } from "react";
import * as Avatar from "@radix-ui/react-avatar";
import * as Dialog from "@radix-ui/react-dialog";
import { ChevronLeft, ChevronRight, UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import { adminApi, resolveUploadUrl } from "../../../lib/api";
import { ROLE_LABELS, isStaff } from "../../../lib/staffRoles";
import useAuthStore from "../../../store/useAuthStore";
import { useMaintenanceStore } from "../../../store/useMaintenanceStore";
import { SearchInput } from "../../../components/admin/devclub/search-input";

const roles = Object.entries(ROLE_LABELS);
const providers = { LOCAL: "Email", GOOGLE: "Google" };
const defaultQuery = { search: "", role: "", access: "", provider: "", page: 1 };
const pageSize = 20;
const muted = "text-zinc-500 dark:text-zinc-400";
const divider = "border-zinc-200 dark:border-zinc-800";
const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500";
const button = `inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${focus}`;
const secondary = `${button} ${divider} hover:bg-zinc-100 dark:hover:bg-zinc-800`;
const primary = `${button} border-transparent bg-indigo-600 text-white hover:bg-indigo-700`;
const danger = `${button} border-rose-200 text-rose-700 hover:bg-rose-50 dark:border-rose-900/60 dark:text-rose-300 dark:hover:bg-rose-950/40`;
const field = `min-h-10 w-full min-w-0 rounded-lg border bg-white px-3 py-2 text-sm text-zinc-900 disabled:opacity-55 dark:bg-zinc-950 dark:text-zinc-100 ${divider} ${focus}`;
const issue = "rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800 dark:bg-rose-950/40 dark:text-rose-200";
const columns = "sm:grid sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.15fr)_minmax(0,.9fr)_1rem] sm:items-center sm:gap-x-4";
const date = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });
const dateTime = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });

function DateValue({ value, withTime = false, fallback = "—" }) {
  const timestamp = new Date(value);
  if (!value || Number.isNaN(+timestamp)) return fallback;
  return <time dateTime={value}>{(withTime ? dateTime : date).format(timestamp)}</time>;
}

function LastSignIn({ account, detail }) {
  return (
    <DateValue
      value={detail?.lastLoginAt ?? account.lastLoginAt}
      withTime
      fallback={account.invitationExpiresAt ? "Never" : "Not recorded"}
    />
  );
}

function AccessBadge({ account }) {
  let label = "Active";
  let tone = "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300";
  if (account.pendingDeletion) {
    label = "Pending deletion";
    tone = "bg-rose-50 text-rose-800 dark:bg-rose-900/30 dark:text-rose-300";
  } else if (!account.isActive) {
    label = "Inactive";
    tone = "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300";
  } else if (account.invitationExpiresAt) {
    label = Date.parse(account.invitationExpiresAt) <= Date.now() ? "Invite expired" : "Invited";
    tone = "bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300";
  }
  return <span className={`inline-flex w-fit rounded-md px-2 py-1 text-xs font-medium ${tone}`}>{label}</span>;
}

function UserAvatar({ account, className }) {
  const initials = account.name?.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "?";
  const photo = resolveUploadUrl(account.profilePicture);
  return (
    <Avatar.Root aria-hidden="true" className={`grid shrink-0 place-items-center overflow-hidden rounded-xl bg-indigo-50 text-sm font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300 ${className}`}>
      {photo && <Avatar.Image src={photo} alt="" className="size-full object-cover" />}
      <Avatar.Fallback>{initials}</Avatar.Fallback>
    </Avatar.Root>
  );
}

function SelectField({ label, value, onChange, options, disabled }) {
  const id = useId();
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-xs font-medium">{label}</label>
      <select id={id} value={value} onChange={(event) => onChange(event.target.value)} disabled={disabled} className={field}>
        {options.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
      </select>
    </div>
  );
}

function UserRow({ account, onOpen }) {
  return (
    <li>
      <button
        type="button"
        aria-haspopup="dialog"
        className={`grid w-full grid-cols-[minmax(0,1fr)_auto_1rem] gap-x-2 gap-y-2 px-3.5 py-3 text-left hover:bg-zinc-50 focus-visible:z-10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-indigo-500 dark:hover:bg-white/5 sm:px-5 ${columns}`}
        onClick={(event) => onOpen(account, event.currentTarget)}
      >
        <span className="col-span-2 flex min-w-0 items-center gap-3 sm:col-span-1">
          <UserAvatar account={account} className="size-10" />
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold">{account.name}</span>
            <span className={`block truncate text-xs ${muted}`}>{account.email}</span>
          </span>
        </span>
        <span className="col-start-1 row-start-2 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 pl-[3.25rem] text-xs font-medium sm:col-auto sm:row-auto sm:pl-0">
          {ROLE_LABELS[account.role] ?? account.role}
          {!isStaff(account.role) && !account.hasProfile && <span className="text-xs font-normal text-amber-700 dark:text-amber-300">Profile incomplete</span>}
        </span>
        <span className="col-start-2 row-start-2 self-start sm:col-auto sm:row-auto sm:self-auto">
          <AccessBadge account={account} />
        </span>
        <span className={`col-span-2 row-start-3 pl-[3.25rem] text-xs sm:col-auto sm:row-auto sm:pl-0 ${muted}`}>
          <span className="sm:hidden">Last sign-in · </span><LastSignIn account={account} />
        </span>
        <ChevronRight size={16} aria-hidden="true" className="col-start-3 row-start-1 self-center text-zinc-400 sm:col-auto sm:row-auto" />
      </button>
    </li>
  );
}

export default function AdminUsersPage() {
  const [query, setQuery] = useState(defaultQuery);
  const [search, setSearch] = useState("");
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState(null);
  const [selection, setSelection] = useState(null);
  const opener = useRef(null);
  const heading = useRef(null);
  const currentUser = useAuthStore((state) => state.user);
  const maintenance = useMaintenanceStore((state) => state.status?.active);
  const canManage = currentUser?.role === "SUPER_ADMIN" && !maintenance;

  function setFilter(key, value) {
    setQuery((current) => current[key] === value ? current : { ...current, [key]: value, page: 1 });
  }

  useEffect(() => {
    const timer = setTimeout(() => setFilter("search", search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const controller = new AbortController();
    adminApi.listUsers({
      page: query.page,
      limit: pageSize,
      search: query.search,
      role: query.role,
      provider: query.provider,
      isActive: query.access === "active" ? true : query.access === "inactive" ? false : undefined,
      pendingDeletion: query.access === "pending-deletion",
      signal: controller.signal,
    }).then(({ data }) => {
      if (controller.signal.aborted) return;
      const lastPage = Math.max(1, data.pagination.totalPages);
      if (query.page > lastPage) {
        setQuery((current) => ({ ...current, page: lastPage }));
        return;
      }
      setResult({ query, revision, data });
    }).catch((error) => {
      if (!controller.signal.aborted) setResult({ query, revision, error: error.message || "Could not load users." });
    });
    return () => controller.abort();
  }, [query, revision]);

  const activeResult = result?.query === query ? result : null;
  const loading = activeResult?.revision !== revision;
  const users = activeResult?.data?.users ?? [];
  const pagination = activeResult?.data?.pagination;
  const hasFilters = Boolean(search || query.role || query.access || query.provider);
  const selectedAccount = selection?.id ? users.find(({ id }) => id === selection.id) ?? selection : null;

  function reload() {
    setRevision((current) => current + 1);
  }

  function clearFilters() {
    setSearch("");
    setQuery(defaultQuery);
  }

  function changePage(page) {
    setQuery((current) => ({ ...current, page }));
  }

  function openAccount(account, trigger) {
    opener.current = trigger;
    setSelection(account);
  }

  return (
    <Dialog.Root open={Boolean(selection)} onOpenChange={(open) => { if (!open) setSelection(null); }}>
      <div className="mx-auto max-w-6xl space-y-5 pt-5">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <h1 ref={heading} tabIndex={-1} className="text-3xl font-semibold tracking-tight sm:text-4xl">Users</h1>
          {canManage && (
            <button type="button" aria-haspopup="dialog" className={primary} onClick={(event) => openAccount({}, event.currentTarget)}>
              <UserPlus size={16} aria-hidden="true" /> Invite user
            </button>
          )}
        </header>

        <section aria-label="User filters" className="grid grid-cols-2 items-end gap-3 sm:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))]">
          <div className="col-span-2 sm:col-span-1">
            <SearchInput
              label="Search users"
              value={search}
              placeholder="Search by name or email"
              onChange={setSearch}
              onSubmit={(value) => setFilter("search", value.trim())}
              onClear={() => { setSearch(""); setFilter("search", ""); }}
              clearLabel="Clear user search"
              busy={loading && Boolean(query.search)}
            />
          </div>
          <SelectField label="Role" value={query.role} options={[["", "All roles"], ...roles]} onChange={(value) => setFilter("role", value)} />
          <SelectField label="Account access" value={query.access} options={[
            ["", "All accounts"], ["active", "Enabled"], ["inactive", "Inactive"],
            ...(currentUser?.role === "SUPER_ADMIN" ? [["pending-deletion", "Pending deletion"]] : []),
          ]} onChange={(value) => setFilter("access", value)} />
          <SelectField label="Sign-in method" value={query.provider} options={[["", "All methods"], ...Object.entries(providers)]} onChange={(value) => setFilter("provider", value)} />
        </section>

        <section aria-label="User results" aria-busy={loading} className={`overflow-hidden rounded-xl border bg-white dark:bg-zinc-900 ${divider}`}>
          <div className={`flex min-h-12 flex-wrap items-center justify-between gap-2 border-b px-3.5 py-2 sm:px-5 ${divider}`}>
            <p className={`text-xs tabular-nums ${muted}`} aria-live="polite">
              {pagination?.total
                ? `${(pagination.page - 1) * pageSize + 1}–${(pagination.page - 1) * pageSize + users.length} of ${pagination.total.toLocaleString("en-IN")} ${pagination.total === 1 ? "user" : "users"}`
                : "User directory"}
            </p>
            {hasFilters && <button type="button" onClick={clearFilters} className={`rounded text-xs font-semibold text-indigo-700 hover:underline dark:text-indigo-300 ${focus}`}>Clear filters</button>}
          </div>
          {activeResult?.error && (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-3 p-4">
              <p className="text-sm text-rose-700 dark:text-rose-300">{activeResult.error}</p>
              <button type="button" onClick={reload} className={secondary}>Retry</button>
            </div>
          )}
          {loading && !pagination && <LoadingSkeleton kind="table" label="Loading users" />}
          {pagination && !users.length && <p className={`px-5 py-10 text-sm ${muted}`}>{hasFilters ? "No users match these filters." : "No users yet."}</p>}
          {users.length > 0 && (
            <>
              <div aria-hidden="true" className={`hidden bg-zinc-50 px-5 py-2 text-xs font-medium dark:bg-zinc-950/30 ${muted} ${columns}`}>
                <span>Account</span><span>Role</span><span>Status</span><span>Last sign-in</span>
              </div>
              <ul aria-label="Accounts" className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {users.map((account) => <UserRow key={account.id} account={account} onOpen={openAccount} />)}
              </ul>
            </>
          )}
          {pagination?.totalPages > 1 && (
            <nav aria-label="User pages" className={`flex items-center justify-between gap-2 border-t px-3.5 py-3 sm:px-5 ${divider}`}>
              <button type="button" onClick={() => changePage(query.page - 1)} disabled={loading || query.page <= 1} className={secondary}><ChevronLeft size={15} aria-hidden="true" /> Previous</button>
              <span className={`text-xs tabular-nums ${muted}`}>Page {pagination.page} of {pagination.totalPages}</span>
              <button type="button" onClick={() => changePage(query.page + 1)} disabled={loading || query.page >= pagination.totalPages} className={secondary}>Next <ChevronRight size={15} aria-hidden="true" /></button>
            </nav>
          )}
        </section>
      </div>

      {selection && (
        <AccountPanel
          key={selection.id ?? "invite"}
          account={selectedAccount}
          ownAccount={Boolean(selectedAccount && selectedAccount.id === currentUser?.id)}
          canManage={canManage}
          onClose={() => setSelection(null)}
          onChanged={(created) => { if (created) changePage(1); reload(); }}
          onRestoreFocus={() => {
            const target = opener.current?.isConnected ? opener.current : heading.current;
            target?.focus({ preventScroll: true });
          }}
        />
      )}
    </Dialog.Root>
  );
}

function AccountFacts({ fields }) {
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
      {fields.map(([label, content]) => (
        <div key={label} className="min-w-0">
          <dt className={`text-xs ${muted}`}>{label}</dt>
          <dd className="mt-0.5 break-words text-sm font-medium">{content}</dd>
        </div>
      ))}
    </dl>
  );
}

function AccountPanel({ account, ownAccount, canManage, onClose, onChanged, onRestoreFocus }) {
  const [detail, setDetail] = useState(null);
  const [detailError, setDetailError] = useState("");
  const [detailRevision, setDetailRevision] = useState(0);
  const [mode, setMode] = useState(account ? "view" : "invite");
  const [name, setName] = useState(account?.name ?? "");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState(account?.role ?? "SUPPORT");
  const [active, setActive] = useState(account?.isActive ?? true);
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");
  const userId = account?.id;
  const showActivity = Boolean(account && !account.pendingDeletion && !isStaff(account.role));
  const closeButton = useRef(null);
  const actionHeading = useRef(null);

  useEffect(() => {
    if (!userId || !showActivity) return;
    const controller = new AbortController();
    adminApi.getUserDetail(userId, { signal: controller.signal }).then(({ data }) => {
      if (!controller.signal.aborted) { setDetail(data); setDetailError(""); }
    }).catch((err) => {
      if (!controller.signal.aborted) setDetailError(err.message || "Could not load account activity.");
    });
    return () => controller.abort();
  }, [userId, showActivity, detailRevision]);

  useEffect(() => {
    if (mode === "edit" || mode === "delete") actionHeading.current?.focus();
  }, [mode]);

  function changeMode(next) {
    setError("");
    if (next === "edit") {
      setName(account.name);
      setRole(account.role);
      setActive(account.isActive);
    }
    setMode(next);
  }

  async function save(action) {
    if (!canManage || pending) return;
    setPending(action);
    setError("");
    try {
      if (action === "delete") {
        const { message } = await adminApi.deleteUser(userId);
        toast.success(message || "Account deleted");
      } else if (action === "resend") {
        await adminApi.resendInvitation(userId);
        toast.success("New invitation queued");
      } else if (userId) {
        await adminApi.updateUser(userId, { name: name.trim(), role, isActive: active });
        toast.success("Account updated");
      } else {
        await adminApi.inviteUser({ name: name.trim(), email: email.trim(), role });
        toast.success("Account created and invitation queued");
      }
      onChanged(!userId);
      if (action !== "resend") onClose();
    } catch (err) {
      setError(err.message || "Could not save this change.");
    } finally {
      setPending("");
    }
  }

  function preventDismissWhileSaving(event) {
    if (pending) event.preventDefault();
  }

  const busy = Boolean(pending);
  const mentorStatus = detail?.mentorProfile?.approvalStatus ?? account?.mentorApprovalStatus;

  return (
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-[60] bg-zinc-950/55" />
      <Dialog.Content
        onOpenAutoFocus={(event) => { event.preventDefault(); closeButton.current?.focus(); }}
        onCloseAutoFocus={(event) => { event.preventDefault(); onRestoreFocus(); }}
        onEscapeKeyDown={preventDismissWhileSaving}
        onInteractOutside={preventDismissWhileSaving}
        className={`fixed inset-x-0 bottom-0 z-[61] flex max-h-[calc(100dvh-0.75rem)] min-h-0 flex-col overflow-hidden rounded-t-2xl border bg-white text-zinc-950 shadow-lg outline-none dark:bg-zinc-900 dark:text-zinc-100 sm:inset-y-0 sm:left-auto sm:right-0 sm:max-h-none sm:w-full sm:max-w-lg sm:rounded-r-none sm:rounded-l-2xl ${divider}`}
      >
        <header className={`flex shrink-0 items-start gap-3 border-b px-4 py-4 sm:px-6 ${divider}`}>
          {account && <UserAvatar account={account} className="size-11" />}
          <div className="min-w-0 flex-1">
            <Dialog.Title className="break-words text-lg font-semibold tracking-tight">{account?.name ?? "Invite user"}</Dialog.Title>
            <Dialog.Description className={`mt-0.5 break-words text-sm ${muted}`}>
              {account?.email ?? "Send an email invitation so the user can set up their account."}
            </Dialog.Description>
          </div>
          <Dialog.Close ref={closeButton} type="button" aria-label="Close account details" disabled={busy} className={`grid size-9 shrink-0 place-items-center rounded-lg text-zinc-500 hover:bg-zinc-100 disabled:opacity-50 dark:hover:bg-zinc-800 ${focus}`}><X size={17} aria-hidden="true" /></Dialog.Close>
        </header>
        <div className="min-h-0 space-y-5 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6">
          {error && <p role="alert" className={issue}>{error}</p>}

          {mode === "view" && (
            <>
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-semibold">Account overview</h2>
                  <AccessBadge account={account} />
                </div>
                <AccountFacts fields={[
                  ["Role", ROLE_LABELS[account.role] ?? account.role],
                  ["Sign-in method", providers[account.provider] ?? account.provider ?? "—"],
                  ["Account verification", account.isVerified ? "Verified" : "Unverified"],
                  ["Last sign-in", <LastSignIn account={account} detail={detail} />],
                  ["Joined", <DateValue value={account.createdAt} />],
                  ...(account.invitationExpiresAt ? [["Invitation expires", <DateValue value={account.invitationExpiresAt} withTime />]] : []),
                ]} />
              </section>

              {showActivity && (
                <section className={`space-y-3 border-t pt-4 ${divider}`}>
                  <h2 className="text-base font-semibold">Profile and activity</h2>
                  <AccountFacts fields={[
                    ["Profile", account.hasProfile ? "On file" : "Incomplete"],
                    ...(account.role === "MENTOR" && mentorStatus ? [["Mentor approval", mentorStatus.charAt(0) + mentorStatus.slice(1).toLowerCase()]] : []),
                    ...(detail?.stats ? [
                      ["Bookings", detail.stats.bookingCount.toLocaleString("en-IN")],
                      ["Successful payments", currency.format(detail.stats.paymentTotal)],
                    ] : []),
                  ]} />
                  {!detail && !detailError && <LoadingSkeleton kind="details" label="Loading account activity" />}
                  {detailError && (
                    <div role="alert" className="flex flex-wrap items-center justify-between gap-2">
                      <p className={`text-sm ${muted}`}>{detailError}</p>
                      <button type="button" className={secondary} onClick={() => { setDetailError(""); setDetailRevision((value) => value + 1); }}>Retry</button>
                    </div>
                  )}
                </section>
              )}

              {canManage && (
                <section className={`space-y-3 border-t pt-4 ${divider}`}>
                  <h2 className="text-base font-semibold">Account actions</h2>
                  <div className="flex flex-wrap gap-2">
                    {!account.pendingDeletion && <button type="button" className={secondary} disabled={busy} onClick={() => changeMode("edit")}>Edit account</button>}
                    {!account.pendingDeletion && account.invitationExpiresAt && account.isActive && <button type="button" className={secondary} disabled={busy} onClick={() => save("resend")}>{pending === "resend" ? "Sending…" : "Resend invitation"}</button>}
                    {!ownAccount && <button type="button" className={danger} disabled={busy} onClick={() => changeMode("delete")}>Delete account</button>}
                  </div>
                </section>
              )}
            </>
          )}

          {(mode === "edit" || mode === "invite") && (
            <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); void save(mode); }}>
              {account && <h2 ref={actionHeading} tabIndex={-1} className="text-base font-semibold">Edit account</h2>}
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium">Name</span>
                <input className={field} value={name} onChange={(event) => setName(event.target.value)} maxLength={120} required disabled={busy || !canManage} />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium">Email</span>
                <input type="email" className={field} value={account?.email ?? email} onChange={(event) => setEmail(event.target.value)} readOnly={Boolean(account)} required disabled={busy || !canManage} />
              </label>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <SelectField label="Role" value={role} onChange={setRole} options={roles} disabled={busy || ownAccount || !canManage} />
                {account && !ownAccount && <SelectField label="Access" value={String(active)} onChange={(value) => setActive(value === "true")} options={[["true", "Active"], ["false", "Inactive"]]} disabled={busy || !canManage} />}
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="submit" className={primary} disabled={busy || !canManage || !name.trim()}>{busy ? "Saving…" : account ? "Save changes" : "Send invitation"}</button>
                <button type="button" className={secondary} disabled={busy} onClick={account ? () => changeMode("view") : onClose}>Cancel</button>
              </div>
            </form>
          )}

          {mode === "delete" && (
            <section className="space-y-3">
              <h2 ref={actionHeading} tabIndex={-1} className="text-base font-semibold">Permanently delete account</h2>
              <p className={`text-sm ${muted}`}>This permanently removes {account.name}’s account, profile and related records from PeerSupport. The email can then be used to register again. Any active bookings or unsettled payments must be resolved first.</p>
              <p className={`text-sm ${muted}`}>Cloudinary will also remove the account’s uploaded photos and documents.</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={danger} disabled={busy || !canManage} onClick={() => save("delete")}>{busy ? "Deleting…" : "Confirm deletion"}</button>
                <button type="button" className={secondary} disabled={busy} onClick={() => changeMode("view")}>Cancel</button>
              </div>
            </section>
          )}
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  );
}
