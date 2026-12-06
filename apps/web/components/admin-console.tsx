'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { Dictionary, Locale } from '@sms/i18n';

interface AdminUserView {
  id: string;
  email: string;
  nameEn: string;
  nameAr: string | null;
  isActive: boolean;
  allBranches: boolean;
  roles: Array<{ id: string; code: string; nameEn: string; nameAr: string }>;
  branches: Array<{ id: string; code: string; nameEn: string; nameAr: string }>;
  lastLoginAt: string | null;
}

interface AdminRoleView {
  id: string;
  code: string;
  nameEn: string;
  nameAr: string;
  isSystem: boolean;
  permissionCodes: string[];
}

interface AdminAuditView {
  id: string;
  action: string;
  actorType: string | null;
  actorId: string | null;
  entityType: string;
  entityId: string | null;
  createdAt: string;
}

interface AdminSessionView {
  id: string;
  createdAt: string;
  lastSeenAt: string;
  revokedAt: string | null;
  ipAddress: string | null;
  userAgent: string | null;
}

interface AdminConsoleProps {
  locale: Locale;
  csrfToken: string | null;
  currentUserId: string;
  users: AdminUserView[];
  roles: AdminRoleView[];
  audit: AdminAuditView[];
  labels: Dictionary['admin'];
  authLabels: Dictionary['auth'];
}

function formValue(form: FormData, name: string): string {
  return String(form.get(name) ?? '').trim();
}

function parseList(value: string): string[] {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

export function AdminConsole({
  locale,
  csrfToken,
  currentUserId,
  users,
  roles,
  audit,
  labels,
  authLabels,
}: AdminConsoleProps) {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [resetToken, setResetToken] = useState<string | null>(null);
  const [sessions, setSessions] = useState<AdminSessionView[] | null>(null);

  async function api(
    path: string,
    method: string,
    body?: unknown,
  ): Promise<Record<string, unknown>> {
    if (!csrfToken) throw new Error(labels.actionFailed);
    const response = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: {
        'x-csrf-token': csrfToken,
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const data =
      response.status === 204
        ? {}
        : ((await response.json().catch(() => ({}))) as Record<string, unknown>);
    if (!response.ok) {
      throw new Error(typeof data.message === 'string' ? data.message : labels.actionFailed);
    }
    return data;
  }

  async function run(action: () => Promise<void>) {
    setError(null);
    setMessage(null);
    try {
      await action();
      setMessage(labels.saved);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : labels.actionFailed);
    }
  }

  async function createUser(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    await run(async () => {
      await api('/api/v1/admin/users', 'POST', {
        email: formValue(form, 'email'),
        nameEn: formValue(form, 'nameEn'),
        nameAr: formValue(form, 'nameAr') || undefined,
        password: formValue(form, 'password'),
        roleCodes: parseList(formValue(form, 'roleCodes')),
        branchCodes: parseList(formValue(form, 'branchCodes')),
        allBranches: form.get('allBranches') === 'on',
      });
      formElement.reset();
    });
  }

  async function assignRoles(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const userId = formValue(form, 'userId');
    await run(async () => {
      await api(`/api/v1/admin/users/${encodeURIComponent(userId)}/roles`, 'POST', {
        roleCodes: parseList(formValue(form, 'roleCodes')),
      });
    });
  }

  async function assignBranches(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const userId = formValue(form, 'userId');
    await run(async () => {
      await api(`/api/v1/admin/users/${encodeURIComponent(userId)}/branches`, 'POST', {
        branchCodes: parseList(formValue(form, 'branchCodes')),
        allBranches: form.get('allBranches') === 'on',
      });
    });
  }

  async function createRole(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    await run(async () => {
      await api('/api/v1/admin/roles', 'POST', {
        code: formValue(form, 'code'),
        nameEn: formValue(form, 'nameEn'),
        nameAr: formValue(form, 'nameAr'),
        permissionCodes: parseList(formValue(form, 'permissionCodes')),
      });
      formElement.reset();
    });
  }

  async function changePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    await run(async () => {
      await api('/api/v1/auth/password', 'POST', {
        currentPassword: formValue(form, 'currentPassword'),
        newPassword: formValue(form, 'newPassword'),
      });
      formElement.reset();
      setMessage(authLabels.passwordUpdated);
    });
  }

  async function toggleActive(user: AdminUserView) {
    await run(async () => {
      await api(`/api/v1/admin/users/${encodeURIComponent(user.id)}`, 'PATCH', {
        isActive: !user.isActive,
      });
    });
  }

  async function revokeSessions(user: AdminUserView) {
    await run(async () => {
      await api(`/api/v1/admin/users/${encodeURIComponent(user.id)}/sessions/revoke`, 'POST');
      setSessions(null);
    });
  }

  async function issueReset(user: AdminUserView) {
    await run(async () => {
      const result = await api(
        `/api/v1/admin/users/${encodeURIComponent(user.id)}/password-reset`,
        'POST',
      );
      setResetToken(typeof result.token === 'string' ? result.token : null);
    });
  }

  async function showSessions(user: AdminUserView) {
    setError(null);
    try {
      const result = await api(
        `/api/v1/admin/users/${encodeURIComponent(user.id)}/sessions`,
        'GET',
      );
      setSessions(Array.isArray(result.sessions) ? (result.sessions as AdminSessionView[]) : []);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : labels.actionFailed);
    }
  }

  async function revokeOneSession(sessionId: string) {
    await run(async () => {
      await api(`/api/v1/admin/sessions/${encodeURIComponent(sessionId)}/revoke`, 'POST');
      setSessions(
        (current) =>
          current?.map((session) =>
            session.id === sessionId
              ? { ...session, revokedAt: new Date().toISOString() }
              : session,
          ) ?? null,
      );
    });
  }

  async function logout() {
    await run(async () => {
      await api('/api/v1/auth/logout', 'POST');
      window.location.assign(`/${locale}/login`);
    });
  }

  return (
    <div className="space-y-8">
      {message ? (
        <p className="rounded-lg bg-green-50 p-3 text-sm text-green-800">{message}</p>
      ) : null}
      {error ? <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p> : null}
      {resetToken ? (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm">
          <p className="font-semibold">{labels.passwordResetToken}</p>
          <code className="mt-2 block break-all rounded bg-white p-2">{resetToken}</code>
          <p className="mt-2 text-xs">{labels.resetTokenHint}</p>
        </div>
      ) : null}

      <section className="rounded-2xl border border-ink/10 bg-card p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-ink">{labels.createUser}</h2>
          <button
            type="button"
            onClick={logout}
            className="rounded-lg border border-ink/15 px-3 py-1.5 text-sm"
          >
            {authLabels.signOut}
          </button>
        </div>
        <form onSubmit={createUser} className="mt-4 grid gap-3 md:grid-cols-2">
          <input
            name="email"
            type="email"
            required
            placeholder={labels.email}
            className="rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
          />
          <input
            name="password"
            type="password"
            required
            placeholder={labels.password}
            className="rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
          />
          <input
            name="nameEn"
            required
            placeholder={labels.nameEn}
            className="rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
          />
          <input
            name="nameAr"
            placeholder={labels.nameAr}
            className="rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
          />
          <input
            name="roleCodes"
            placeholder={labels.roleCodes}
            className="rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
          />
          <input
            name="branchCodes"
            placeholder={labels.branchCodes}
            className="rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
          />
          <label className="flex items-center gap-2 text-sm text-ink/70">
            <input name="allBranches" type="checkbox" /> {labels.allBranches}
          </label>
          <button
            type="submit"
            className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white"
          >
            {labels.create}
          </button>
        </form>
      </section>

      <section className="rounded-2xl border border-ink/10 bg-card p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-ink">{labels.users}</h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-start text-xs uppercase text-ink/50">
              <tr>
                <th className="p-2 text-start">{labels.email}</th>
                <th className="p-2 text-start">{labels.roles}</th>
                <th className="p-2 text-start">{labels.branches}</th>
                <th className="p-2 text-start">{labels.sessions}</th>
                <th className="p-2 text-start">{labels.create}</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id} className="border-t border-ink/10 align-top">
                  <td className="p-2">
                    <div className="font-medium">{user.email}</div>
                    <div className="text-xs text-ink/55">
                      {user.nameEn}
                      {user.id === currentUserId ? ` · ${labels.currentUser}` : ''}
                    </div>
                    <span className={user.isActive ? 'text-green-700' : 'text-red-700'}>
                      {user.isActive ? labels.active : labels.inactive}
                    </span>
                  </td>
                  <td className="p-2 text-xs">
                    {user.roles.map((role) => role.code).join(', ') || '—'}
                  </td>
                  <td className="p-2 text-xs">
                    {user.allBranches
                      ? labels.allBranchesLabel
                      : user.branches.map((branch) => branch.code).join(', ') || '—'}
                  </td>
                  <td className="p-2">
                    <button
                      type="button"
                      onClick={() => showSessions(user)}
                      className="rounded border border-ink/15 px-2 py-1 text-xs"
                    >
                      {labels.sessions}
                    </button>
                  </td>
                  <td className="space-y-1 p-2">
                    <button
                      type="button"
                      onClick={() => toggleActive(user)}
                      className="block rounded border border-ink/15 px-2 py-1 text-xs"
                    >
                      {user.isActive ? labels.deactivate : labels.activate}
                    </button>
                    <button
                      type="button"
                      onClick={() => revokeSessions(user)}
                      className="block rounded border border-ink/15 px-2 py-1 text-xs"
                    >
                      {labels.revokeSessions}
                    </button>
                    <button
                      type="button"
                      onClick={() => issueReset(user)}
                      className="block rounded border border-ink/15 px-2 py-1 text-xs"
                    >
                      {labels.resetPassword}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <form
          onSubmit={assignRoles}
          className="rounded-2xl border border-ink/10 bg-card p-6 shadow-sm"
        >
          <h2 className="text-lg font-semibold text-ink">{labels.assignRoles}</h2>
          <select
            name="userId"
            required
            className="mt-3 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
          >
            <option value="">{labels.selectUser}</option>
            {users.map((user) => (
              <option key={user.id} value={user.id}>
                {user.email}
              </option>
            ))}
          </select>
          <input
            name="roleCodes"
            required
            placeholder={labels.roleCodes}
            className="mt-3 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="mt-3 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white"
          >
            {labels.assignRoles}
          </button>
        </form>

        <form
          onSubmit={assignBranches}
          className="rounded-2xl border border-ink/10 bg-card p-6 shadow-sm"
        >
          <h2 className="text-lg font-semibold text-ink">{labels.assignBranches}</h2>
          <select
            name="userId"
            required
            className="mt-3 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
          >
            <option value="">{labels.selectUser}</option>
            {users.map((user) => (
              <option key={user.id} value={user.id}>
                {user.email}
              </option>
            ))}
          </select>
          <input
            name="branchCodes"
            placeholder={labels.branchCodes}
            className="mt-3 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
          />
          <label className="mt-3 flex items-center gap-2 text-sm text-ink/70">
            <input name="allBranches" type="checkbox" /> {labels.allBranches}
          </label>
          <button
            type="submit"
            className="mt-3 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white"
          >
            {labels.assignBranches}
          </button>
        </form>
      </section>

      {sessions ? (
        <section className="rounded-2xl border border-ink/10 bg-card p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-ink">{labels.sessions}</h2>
          {sessions.length === 0 ? (
            <p className="mt-3 text-sm text-ink/60">{labels.noData}</p>
          ) : null}
          <ul className="mt-3 space-y-2 text-sm">
            {sessions.map((session) => (
              <li
                key={session.id}
                className="flex flex-wrap items-center justify-between gap-2 border-b border-ink/10 pb-2"
              >
                <span>
                  {session.createdAt} · {session.revokedAt ? labels.inactive : labels.active}
                </span>
                <button
                  type="button"
                  onClick={() => revokeOneSession(session.id)}
                  className="rounded border border-ink/15 px-2 py-1 text-xs"
                >
                  {labels.revoke}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="rounded-2xl border border-ink/10 bg-card p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-ink">{labels.createRole}</h2>
        <form onSubmit={createRole} className="mt-4 grid gap-3 md:grid-cols-2">
          <input
            name="code"
            required
            placeholder={labels.roleCode}
            className="rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
          />
          <input
            name="permissionCodes"
            required
            placeholder={labels.permissionCodes}
            className="rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
          />
          <input
            name="nameEn"
            required
            placeholder={labels.nameEn}
            className="rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
          />
          <input
            name="nameAr"
            required
            placeholder={labels.nameAr}
            className="rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white"
          >
            {labels.create}
          </button>
        </form>
        <ul className="mt-4 space-y-1 text-xs text-ink/70">
          {roles.map((role) => (
            <li key={role.id}>
              <span className="font-semibold">{role.code}</span> · {role.permissionCodes.join(', ')}
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-2xl border border-ink/10 bg-card p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-ink">{authLabels.changePassword}</h2>
        <form onSubmit={changePassword} className="mt-4 grid gap-3 md:grid-cols-2">
          <input
            name="currentPassword"
            type="password"
            required
            placeholder={authLabels.currentPassword}
            className="rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
          />
          <input
            name="newPassword"
            type="password"
            required
            placeholder={authLabels.newPassword}
            className="rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white"
          >
            {authLabels.updatePassword}
          </button>
        </form>
      </section>

      <section className="rounded-2xl border border-ink/10 bg-card p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-ink">{labels.auditEvents}</h2>
        <ul className="mt-3 space-y-2 text-xs text-ink/70">
          {audit.map((event) => (
            <li key={event.id} className="border-b border-ink/10 pb-2">
              <span className="font-semibold">{event.action}</span> · {event.createdAt} ·{' '}
              {event.actorType ?? '—'} {event.actorId ?? ''}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
