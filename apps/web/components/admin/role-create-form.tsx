'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { Dictionary } from '@sms/i18n';
import { adminApi, value, values } from './api';

type PermissionOption = {
  code: string;
  module: string;
  action: string;
  scope: string;
  nameEn: string;
};

export function RoleCreateForm({
  csrfToken,
  permissions,
  labels,
}: {
  csrfToken: string | null;
  permissions: PermissionOption[];
  labels: Dictionary['admin']['userAdmin'];
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setSubmitting(true);
    setError(null);
    try {
      await adminApi('/api/v1/admin/roles', 'POST', csrfToken, {
        code: value(form, 'code'),
        nameEn: value(form, 'nameEn'),
        nameAr: value(form, 'nameAr'),
        description: value(form, 'description') || undefined,
        permissionCodes: values(form, 'permissionCodes'),
      });
      formElement.reset();
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : labels.actionFailed);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      className="grid gap-3 rounded-2xl border border-ink/10 bg-card p-6 shadow-sm md:grid-cols-2"
    >
      <h2 className="text-lg font-semibold text-ink md:col-span-2">{labels.createRole}</h2>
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
          required
          className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
        />
      </label>
      <label className="block text-sm font-medium text-ink">
        {labels.roleNameAr}
        <input
          name="nameAr"
          required
          className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
        />
      </label>
      <label className="block text-sm font-medium text-ink">
        {labels.description}
        <input
          name="description"
          className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
        />
      </label>
      <label className="block text-sm font-medium text-ink md:col-span-2">
        {labels.permissions}
        <select
          name="permissionCodes"
          multiple
          size={Math.min(12, Math.max(4, permissions.length))}
          className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
        >
          {permissions.map((permission) => (
            <option key={permission.code} value={permission.code}>
              {permission.code} · {permission.scope}
            </option>
          ))}
        </select>
      </label>
      {error ? <p className="text-sm text-red-700 md:col-span-2">{error}</p> : null}
      <button
        type="submit"
        disabled={submitting}
        className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-60 md:col-span-2"
      >
        {submitting ? labels.creating : labels.createRole}
      </button>
    </form>
  );
}
