'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { Dictionary, Locale } from '@sms/i18n';
import { adminApi, value, values } from './api';

type PermissionOption = {
  code: string;
  module: string;
  action: string;
  scope: string;
  nameEn: string;
};

type RoleView = {
  id: string;
  code: string;
  nameEn: string;
  nameAr: string;
  description: string | null;
  isSystem: boolean;
  isActive: boolean;
  userCount: number;
  permissionCodes: string[];
};

export function RoleDetailActions({
  locale,
  role,
  permissions,
  csrfToken,
  labels,
  canCopy,
}: {
  locale: Locale;
  role: RoleView;
  permissions: PermissionOption[];
  csrfToken: string | null;
  labels: Dictionary['admin']['userAdmin'];
  canCopy: boolean;
}) {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await run(async () => {
      await adminApi(`/api/v1/admin/roles/${encodeURIComponent(role.id)}`, 'PATCH', csrfToken, {
        nameEn: value(form, 'nameEn'),
        nameAr: value(form, 'nameAr'),
        description: value(form, 'description') || undefined,
        permissionCodes: values(form, 'permissionCodes'),
      });
    });
  }

  async function copy(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await run(async () => {
      const result = await adminApi(
        `/api/v1/admin/roles/${encodeURIComponent(role.id)}/copy`,
        'POST',
        csrfToken,
        {
          code: value(form, 'code'),
          nameEn: value(form, 'nameEn'),
          nameAr: value(form, 'nameAr'),
          description: value(form, 'description') || undefined,
        },
      );
      const copied = result.role as { id?: string } | undefined;
      if (copied?.id) window.location.assign(`/${locale}/admin/roles/${copied.id}`);
    });
  }

  async function toggleStatus() {
    if (!window.confirm(role.isActive ? labels.deactivateRole : labels.activateRole)) return;
    await run(async () => {
      await adminApi(
        `/api/v1/admin/roles/${encodeURIComponent(role.id)}/status`,
        'PATCH',
        csrfToken,
        { isActive: !role.isActive },
      );
    });
  }

  const selected = new Set(role.permissionCodes);

  return (
    <div className="space-y-6">
      {message ? (
        <p className="rounded-lg bg-green-50 p-3 text-sm text-green-800">{message}</p>
      ) : null}
      {error ? <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p> : null}
      {!role.isSystem ? (
        <form
          onSubmit={save}
          className="grid gap-3 rounded-2xl border border-ink/10 bg-card p-6 shadow-sm md:grid-cols-2"
        >
          <h2 className="text-lg font-semibold text-ink md:col-span-2">{labels.editRole}</h2>
          <label className="block text-sm font-medium text-ink">
            {labels.roleNameEn}
            <input
              name="nameEn"
              defaultValue={role.nameEn}
              required
              className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-sm font-medium text-ink">
            {labels.roleNameAr}
            <input
              name="nameAr"
              defaultValue={role.nameAr}
              required
              className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-sm font-medium text-ink md:col-span-2">
            {labels.description}
            <input
              name="description"
              defaultValue={role.description ?? ''}
              className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-sm font-medium text-ink md:col-span-2">
            {labels.permissions}
            <select
              name="permissionCodes"
              multiple
              size={Math.min(12, Math.max(4, permissions.length))}
              defaultValue={[...selected]}
              className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
            >
              {permissions.map((permission) => (
                <option key={permission.code} value={permission.code}>
                  {permission.code} · {permission.scope}
                </option>
              ))}
            </select>
          </label>
          <div className="flex flex-wrap gap-2 md:col-span-2">
            <button
              type="submit"
              className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white"
            >
              {labels.saveProfile}
            </button>
            <button
              type="button"
              onClick={toggleStatus}
              disabled={role.userCount > 0 && role.isActive}
              className="rounded-lg border border-ink/15 px-4 py-2 text-sm disabled:opacity-50"
            >
              {role.isActive ? labels.deactivateRole : labels.activateRole}
            </button>
          </div>
        </form>
      ) : (
        <p className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          {labels.systemRole}
        </p>
      )}

      {canCopy ? (
        <form
          onSubmit={copy}
          className="grid gap-3 rounded-2xl border border-ink/10 bg-card p-6 shadow-sm md:grid-cols-2"
        >
          <h2 className="text-lg font-semibold text-ink md:col-span-2">{labels.copyRole}</h2>
          <label className="block text-sm font-medium text-ink">
            {labels.roleCode}
            <input
              name="code"
              required
              className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-sm font-medium text-ink">
            {labels.roleNameEn}
            <input
              name="nameEn"
              defaultValue={`${role.nameEn} copy`}
              required
              className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-sm font-medium text-ink">
            {labels.roleNameAr}
            <input
              name="nameAr"
              defaultValue={`${role.nameAr} - نسخة`}
              required
              className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-sm font-medium text-ink">
            {labels.description}
            <input
              name="description"
              defaultValue={role.description ?? ''}
              className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
            />
          </label>
          <button
            type="submit"
            className="rounded-lg border border-ink/15 px-4 py-2 text-sm md:col-span-2"
          >
            {labels.copyRole}
          </button>
        </form>
      ) : null}
    </div>
  );
}
