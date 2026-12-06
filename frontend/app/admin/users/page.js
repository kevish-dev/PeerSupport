"use client";

import { useEffect, useState, useCallback } from "react";
import { toast } from "sonner";
import { adminApi } from "../../../lib/api";

import { ROLE_LABELS, isStaff } from "../../../lib/staffRoles";
import useAuthStore from "../../../store/useAuthStore";
import { useMaintenanceStore } from "../../../store/useMaintenanceStore";
import { Button, Field, Input, Modal, Select } from "../../../components/ui/kit";

const ROLES = Object.keys(ROLE_LABELS);

const formatDate = (v) => {
  if (!v) return "-";
  try { return new Date(v).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }); } catch { return v; }
};

const ROLE_COLORS = {
  ADMIN: "border-purple-900/50 bg-purple-950/20 text-purple-400",
  MENTOR: "border-blue-900/50 bg-blue-950/20 text-blue-400",
  MENTEE: "border-emerald-900/50 bg-emerald-950/20 text-emerald-400",
};

export default function AdminUsersPage() {
  const [users, setUsers] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [activeFilter, setActiveFilter] = useState("");
  const [dialog, setDialog] = useState(null);
  const currentUser = useAuthStore((state) => state.user);
  const maintenance = useMaintenanceStore((state) => state.status?.active);
  const canManage = currentUser?.role === "SUPER_ADMIN" && !maintenance;

  const loadUsers = useCallback(async (page = 1) => {
    setLoading(true);
    try {
      const res = await adminApi.listUsers({
        page,
        limit: 20,
        search: search || undefined,
        role: roleFilter || undefined,
        isActive: activeFilter === "" ? undefined : activeFilter === "true",
      });
      setUsers(res.data.users);
      setPagination(res.data.pagination);
    } catch (err) {
      toast.error(err.message || "Failed to load users");
    } finally {
      setLoading(false);
    }
  }, [search, roleFilter, activeFilter]);

  useEffect(() => {
    loadUsers(1);
  }, [loadUsers]);

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
        <h1 className="text-3xl font-bold tracking-tight text-zinc-900 dark:text-white">Users</h1>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">Search and filter platform accounts.</p>
        </div>
        {canManage && <Button onClick={() => setDialog({})}>Invite user</Button>}
      </header>

      {/* Filters */}
      <section className="flex flex-wrap items-center gap-3">
        <input
          type="text"
          placeholder="Search name or email..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="min-w-[200px] flex-1 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0a0a0a] px-4 py-2.5 text-sm text-zinc-900 dark:text-white outline-none placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:border-indigo-500 transition-colors shadow-xs"
        />
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0a0a0a] px-4 py-2.5 text-sm text-zinc-900 dark:text-white outline-none focus:border-indigo-500 transition-colors shadow-xs cursor-pointer"
        >
          <option value="">All Roles</option>
          {ROLES.map((r) => (
            <option key={r} value={r}>{ROLE_LABELS[r]}</option>
          ))}
        </select>
        <select
          value={activeFilter}
          onChange={(e) => setActiveFilter(e.target.value)}
          className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0a0a0a] px-4 py-2.5 text-sm text-zinc-900 dark:text-white outline-none focus:border-indigo-500 transition-colors shadow-xs cursor-pointer"
        >
          <option value="">All Status</option>
          <option value="true">Active</option>
          <option value="false">Inactive</option>
        </select>
        <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 pl-2">
          {pagination.total} users
        </div>
      </section>

      {/* Table */}
      <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0a0a0a] overflow-hidden shadow-xs transition-colors">
        {loading ? (
          <div className="flex h-48 items-center justify-center">
            <div className="h-6 w-6 animate-spin rounded-full border-[3px] border-zinc-300 dark:border-zinc-800 border-t-indigo-600 dark:border-t-white" />
          </div>
        ) : users.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm text-zinc-500 dark:text-zinc-400">No users found</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-black/50 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  <th className="px-6 py-4 font-semibold">Name</th>
                  <th className="px-6 py-4 font-semibold">Role</th>
                  <th className="px-6 py-4 font-semibold">Status</th>
                  <th className="px-6 py-4 font-semibold">Joined</th>
                  <th className="px-6 py-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/50">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-900/20 transition-colors">
                    <td className="px-6 py-4">
                      <p className="font-semibold text-zinc-900 dark:text-white">{u.name}</p>
                      <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">{u.email} · {u.provider}</p>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${ROLE_COLORS[u.role] || "border-zinc-300 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 bg-zinc-100 dark:bg-zinc-900/50"}`}>
                        {ROLE_LABELS[u.role]}
                      </span>
                      {!u.hasProfile && !isStaff(u.role) && (
                        <p className="mt-1.5 text-[10px] text-amber-600 dark:text-amber-500/80">Incomplete Profile</p>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <span className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${u.isActive ? "border-emerald-900/50 bg-emerald-950/20 text-emerald-600 dark:text-emerald-400" : "border-red-900/50 bg-red-950/20 text-red-600 dark:text-red-400"}`}>
                        {u.isActive ? u.invitationExpiresAt ? "Invited" : "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-xs text-zinc-500 dark:text-zinc-400">
                      {formatDate(u.createdAt)}
                    </td>
                    <td className="px-6 py-4 text-right">
                      {canManage && (
                        <Button variant="secondary" size="sm" onClick={() => setDialog(u)}>
                          Manage
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {pagination.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-zinc-200 dark:border-zinc-800 px-6 py-4">
            <button
              onClick={() => loadUsers(pagination.page - 1)}
              disabled={pagination.page <= 1}
              className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-black px-4 py-2 text-xs font-semibold text-zinc-800 dark:text-white hover:bg-zinc-100 dark:hover:bg-zinc-900 disabled:opacity-40 transition-colors cursor-pointer"
            >
              Previous
            </button>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Page {pagination.page} of {pagination.totalPages}
            </span>
            <button
              onClick={() => loadUsers(pagination.page + 1)}
              disabled={pagination.page >= pagination.totalPages}
              className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-black px-4 py-2 text-xs font-semibold text-zinc-800 dark:text-white hover:bg-zinc-100 dark:hover:bg-zinc-900 disabled:opacity-40 transition-colors cursor-pointer"
            >
              Next
            </button>
          </div>
        )}
      </section>
      {dialog && (
        <AccountDialog
          account={dialog}
          ownAccount={dialog.id === currentUser?.id}
          onClose={() => setDialog(null)}
          onSaved={(created) => {
            setDialog(null);
            void loadUsers(created || users.length === 1 ? 1 : pagination.page);
          }}
        />
      )}
    </div>
  );
}


function AccountDialog({ account, ownAccount, onClose, onSaved }) {
  const editing = Boolean(account.id);
  const [name, setName] = useState(account.name || "");
  const [email, setEmail] = useState(account.email || "");
  const [role, setRole] = useState(account.role || "SUPPORT");
  const [active, setActive] = useState(account.isActive ?? true);
  const [removing, setRemoving] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save(action) {
    setSaving(true);
    setError("");
    try {
      if (action === "delete") {
        await adminApi.deleteUser(account.id);
        toast.success("Account deleted");
      } else if (action === "invite-again") {
        await adminApi.resendInvitation(account.id);
        toast.success("New invitation queued");
      } else if (editing) {
        await adminApi.updateUser(account.id, { name, role, isActive: active });
        toast.success("Account updated");
      } else {
        await adminApi.inviteUser({ name, email, role });
        toast.success("Account created and invitation queued");
      }
      onSaved(!editing);
    } catch (error) {
      setError(error.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open onClose={saving ? undefined : onClose} title={editing ? "Manage account" : "Invite user"}>
      {removing ? (
        <div className="space-y-4">
          <p className="text-sm text-gray-700">Delete {account.name}’s account? This removes their access and preserves their booking and payment history.</p>
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          <div className="flex gap-2">
            <Button variant="danger" loading={saving} onClick={() => save("delete")}>Delete account</Button>
            <Button variant="secondary" disabled={saving} onClick={() => setRemoving(false)}>Cancel</Button>
          </div>
        </div>
      ) : (
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void save("save"); }}>
          <Field label="Name" required>
            <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} required />
          </Field>
          <Field label="Email">
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} readOnly={editing} required />
          </Field>
          <Field label="Role">
            <Select value={role} onChange={(e) => setRole(e.target.value)} disabled={ownAccount}>
              {ROLES.map((value) => <option key={value} value={value}>{ROLE_LABELS[value]}</option>)}
            </Select>
          </Field>
          {editing && !ownAccount && <Field label="Access">
            <Select value={String(active)} onChange={(e) => setActive(e.target.value === "true")}>
              <option value="true">Active</option><option value="false">Inactive</option>
            </Select>
          </Field>}
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" loading={saving}>{editing ? "Save changes" : "Send invitation"}</Button>
            {account.invitationExpiresAt && account.isActive && (
              <Button type="button" variant="secondary" disabled={saving} onClick={() => save("invite-again")}>Resend invitation</Button>
            )}
            {editing && !ownAccount && (
              <Button type="button" variant="danger" disabled={saving} onClick={() => { setError(""); setRemoving(true); }}>Delete account</Button>
            )}
          </div>
        </form>
      )}
    </Modal>
  );
}
