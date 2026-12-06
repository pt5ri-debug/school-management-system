'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { Dictionary } from '@sms/i18n';
import { USER_CATEGORIES } from '@sms/shared';
import { adminApi, value, values } from './api';

interface UserView {
  id: string;
  email: string;
  username: string | null;
  employeeNumber: string | null;
  nameEn: string;
  nameAr: string | null;
  category: string;
  isActive: boolean;
  isLocked: boolean;
  lockedReason: string | null;
  mustChangePassword: boolean;
  allBranches: boolean;
  defaultBranchId: string | null;
  personProfileId: string | null;
  roles: Array<{ code: string }>;
  branches: Array<{ id: string; code: string }>;
}

type RoleOption = { code: string; nameEn: string; nameAr: string };
type BranchOption = { id: string; code: string; nameEn: string; nameAr: string };
type ProfileOption = { id: string; profileType: string; referenceCode: string; nameEn: string };

export function UserDetailActions({
  user,
  roles,
  branches,
  profiles,
  csrfToken,
  labels,
  isSelf,
  canManageAccess,
  canLock,
  canReset,
  canRevokeSessions,
}: {
  user: UserView;
  roles: RoleOption[];
  branches: BranchOption[];
  profiles: ProfileOption[];
  csrfToken: string | null;
  labels: Dictionary['admin']['userAdmin'];
  isSelf: boolean;
  canManageAccess: boolean;
  canLock: boolean;
  canReset: boolean;
  canRevokeSessions: boolean;
}) {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [resetToken, setResetToken] = useState<string | null>(null);

  async function run(action: () => Promise<void>) {
    setMessage(null);
    setError(null);
    try {
      await action();
      setMessage(labels.saved);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : labels.actionFailed);
    }
  }

  async function saveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await run(async () => {
      await adminApi(`/api/v1/admin/users/${encodeURIComponent(user.id)}`, 'PATCH', csrfToken, {
        email: value(form, 'email'),
        username: value(form, 'username') || null,
        employeeNumber: value(form, 'employeeNumber') || null,
        nameEn: value(form, 'nameEn'),
        nameAr: value(form, 'nameAr') || null,
        category: value(form, 'category'),
        defaultBranchCode: value(form, 'defaultBranchCode') || null,
        personProfileId: value(form, 'personProfileId') || null,
      });
    });
  }

  async function toggleActive() {
    if (!window.confirm(user.isActive ? labels.confirmDeactivate : labels.confirmActivate)) return;
    await run(async () => {
      await adminApi(`/api/v1/admin/users/${encodeURIComponent(user.id)}`, 'PATCH', csrfToken, {
        isActive: !user.isActive,
      });
    });
  }

  async function toggleLock() {
    if (!window.confirm(user.isLocked ? labels.confirmUnlock : labels.confirmLock)) return;
    const reason = user.isLocked ? undefined : window.prompt(labels.lockReason) || undefined;
    await run(async () => {
      await adminApi(
        `/api/v1/admin/users/${encodeURIComponent(user.id)}/lock`,
        user.isLocked ? 'DELETE' : 'POST',
        csrfToken,
        user.isLocked ? undefined : { reason },
      );
    });
  }

  async function assignRoles(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!window.confirm(labels.confirmRoleChange)) return;
    const form = new FormData(event.currentTarget);
    await run(async () => {
      await adminApi(
        `/api/v1/admin/users/${encodeURIComponent(user.id)}/roles`,
        'POST',
        csrfToken,
        { roleCodes: values(form, 'roleCodes') },
      );
    });
  }

  async function assignBranches(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!window.confirm(labels.confirmBranchChange)) return;
    const form = new FormData(event.currentTarget);
    await run(async () => {
      await adminApi(
        `/api/v1/admin/users/${encodeURIComponent(user.id)}/branches`,
        'POST',
        csrfToken,
        {
          branchCodes: values(form, 'branchCodes'),
          allBranches: form.get('allBranches') === 'on',
          defaultBranchCode: value(form, 'defaultBranchCode') || null,
        },
      );
    });
  }

  async function revokeSessions() {
    if (!window.confirm(labels.confirmRevoke)) return;
    await run(async () => {
      await adminApi(
        `/api/v1/admin/users/${encodeURIComponent(user.id)}/sessions/revoke`,
        'POST',
        csrfToken,
      );
    });
  }

  async function issueReset() {
    if (!window.confirm(labels.confirmReset)) return;
    await run(async () => {
      const result = await adminApi(
        `/api/v1/admin/users/${encodeURIComponent(user.id)}/password-reset`,
        'POST',
        csrfToken,
      );
      setResetToken(typeof result.token === 'string' ? result.token : null);
    });
  }

  const selectedRoleCodes = new Set(user.roles.map((role) => role.code));
  const selectedBranchIds = new Set(user.branches.map((branch) => branch.id));

  return (
    <div className="space-y-6">
      {message ? (
        <p className="rounded-lg bg-green-50 p-3 text-sm text-green-800">{message}</p>
      ) : null}
      {error ? <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p> : null}
      {resetToken ? (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm">
          <p className="font-semibold">{labels.resetToken}</p>
          <code className="mt-2 block break-all rounded bg-white p-2">{resetToken}</code>
          <p className="mt-2 text-xs">{labels.resetTokenHint}</p>
        </div>
      ) : null}

      <section className="rounded-2xl border border-ink/10 bg-card p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-ink">{labels.editProfile}</h2>
        <form onSubmit={saveProfile} className="mt-4 grid gap-3 md:grid-cols-2">
          <label className="block text-sm font-medium text-ink">
            {labels.email}
            <input
              name="email"
              type="email"
              defaultValue={user.email}
              required
              className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-sm font-medium text-ink">
            {labels.username}
            <input
              name="username"
              defaultValue={user.username ?? ''}
              className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-sm font-medium text-ink">
            {labels.employeeNumber}
            <input
              name="employeeNumber"
              defaultValue={user.employeeNumber ?? ''}
              className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-sm font-medium text-ink">
            {labels.category}
            <select
              name="category"
              defaultValue={user.category}
              className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
            >
              {USER_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {labels.categories[category]}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium text-ink">
            {labels.nameEn}
            <input
              name="nameEn"
              defaultValue={user.nameEn}
              required
              className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-sm font-medium text-ink">
            {labels.nameAr}
            <input
              name="nameAr"
              defaultValue={user.nameAr ?? ''}
              className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-sm font-medium text-ink">
            {labels.defaultBranch}
            <select
              name="defaultBranchCode"
              defaultValue={user.defaultBranchId ?? ''}
              className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
            >
              <option value="">{labels.none}</option>
              {branches.map((branch) => (
                <option key={branch.id} value={branch.code}>
                  {branch.code}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium text-ink">
            {labels.profile}
            <select
              name="personProfileId"
              defaultValue={user.personProfileId ?? ''}
              className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
            >
              <option value="">{labels.none}</option>
              {profiles.map((profile) => (
                <option key={profile.id} value={profile.id}>
                  {profile.profileType} · {profile.referenceCode} · {profile.nameEn}
                </option>
              ))}
            </select>
          </label>
          <button
            type="submit"
            className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white md:col-span-2"
          >
            {labels.saveProfile}
          </button>
        </form>
      </section>

      <section className="rounded-2xl border border-ink/10 bg-card p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-ink">{labels.security}</h2>
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={toggleActive}
            disabled={isSelf}
            className="rounded-lg border border-ink/15 px-3 py-2 text-sm disabled:opacity-50"
          >
            {user.isActive ? labels.deactivate : labels.activate}
          </button>
          {canLock ? (
            <button
              type="button"
              onClick={toggleLock}
              disabled={isSelf}
              className="rounded-lg border border-amber-300 px-3 py-2 text-sm text-amber-800 disabled:opacity-50"
            >
              {user.isLocked ? labels.unlock : labels.lock}
            </button>
          ) : null}
          {canRevokeSessions ? (
            <button
              type="button"
              onClick={revokeSessions}
              className="rounded-lg border border-ink/15 px-3 py-2 text-sm"
            >
              {labels.revokeSessions}
            </button>
          ) : null}
          {canReset ? (
            <button
              type="button"
              onClick={issueReset}
              className="rounded-lg border border-ink/15 px-3 py-2 text-sm"
            >
              {labels.issueReset}
            </button>
          ) : null}
        </div>
        {user.isLocked ? (
          <p className="mt-3 text-xs text-amber-800">
            {labels.lockReason}: {user.lockedReason ?? '—'}
          </p>
        ) : null}
        {user.mustChangePassword ? (
          <p className="mt-3 text-xs text-amber-800">{labels.mustChangePassword}</p>
        ) : null}
      </section>

      {canManageAccess && !isSelf ? (
        <section className="grid gap-6 lg:grid-cols-2">
          <form
            onSubmit={assignRoles}
            className="rounded-2xl border border-ink/10 bg-card p-6 shadow-sm"
          >
            <h2 className="text-lg font-semibold text-ink">{labels.roles}</h2>
            <select
              name="roleCodes"
              multiple
              size={Math.min(8, Math.max(3, roles.length))}
              defaultValue={[...selectedRoleCodes]}
              className="mt-4 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
            >
              {roles.map((role) => (
                <option key={role.code} value={role.code}>
                  {role.code}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="mt-4 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white"
            >
              {labels.editRole}
            </button>
          </form>
          <form
            onSubmit={assignBranches}
            className="rounded-2xl border border-ink/10 bg-card p-6 shadow-sm"
          >
            <h2 className="text-lg font-semibold text-ink">{labels.branches}</h2>
            <select
              name="branchCodes"
              multiple
              size={Math.min(8, Math.max(3, branches.length))}
              defaultValue={[...selectedBranchIds]}
              className="mt-4 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
            >
              {branches.map((branch) => (
                <option key={branch.id} value={branch.code}>
                  {branch.code} · {branch.nameEn}
                </option>
              ))}
            </select>
            <label className="mt-3 flex items-center gap-2 text-sm text-ink/75">
              <input name="allBranches" type="checkbox" defaultChecked={user.allBranches} />{' '}
              {labels.allBranches}
            </label>
            <label className="mt-3 block text-sm font-medium text-ink">
              {labels.defaultBranch}
              <select
                name="defaultBranchCode"
                defaultValue={user.defaultBranchId ?? ''}
                className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
              >
                <option value="">{labels.none}</option>
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.code}>
                    {branch.code}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="submit"
              className="mt-4 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white"
            >
              {labels.changeBranchAccess}
            </button>
          </form>
        </section>
      ) : null}
    </div>
  );
}
