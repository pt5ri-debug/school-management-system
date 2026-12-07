'use client';

import { useState } from 'react';
import type { Dictionary, Locale } from '@sms/i18n';
import { USER_CATEGORIES } from '@sms/shared';
import { adminApi, value, values } from './api';

type RoleOption = { code: string; nameEn: string; nameAr: string };
type BranchOption = { code: string; nameEn: string; nameAr: string };
type ProfileOption = { id: string; profileType: string; referenceCode: string; nameEn: string };

export function UserCreateForm({
  locale,
  csrfToken,
  roles,
  branches,
  profiles,
  labels,
  initialProfileId,
}: {
  locale: Locale;
  csrfToken: string | null;
  roles: RoleOption[];
  branches: BranchOption[];
  profiles: ProfileOption[];
  labels: Dictionary['admin']['userAdmin'];
  initialProfileId?: string;
}) {
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSubmitting(true);
    setError(null);
    try {
      const result = await adminApi('/api/v1/admin/users', 'POST', csrfToken, {
        email: value(form, 'email'),
        username: value(form, 'username') || undefined,
        employeeNumber: value(form, 'employeeNumber') || undefined,
        nameEn: value(form, 'nameEn'),
        nameAr: value(form, 'nameAr') || undefined,
        category: value(form, 'category'),
        password: value(form, 'password'),
        mustChangePassword: form.get('mustChangePassword') === 'on',
        roleCodes: values(form, 'roleCodes'),
        branchCodes: values(form, 'branchCodes'),
        allBranches: form.get('allBranches') === 'on',
        defaultBranchCode: value(form, 'defaultBranchCode') || undefined,
        personProfileId: value(form, 'personProfileId') || undefined,
      });
      const user = result.user as { id?: string } | undefined;
      window.location.assign(`/${locale}/admin/users/${user?.id ?? ''}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : labels.actionFailed);
    } finally {
      setSubmitting(false);
    }
  }
  return (
    <form onSubmit={submit} className="grid gap-4 md:grid-cols-2">
      <label className="block text-sm font-medium text-ink">
        {labels.email}
        <input
          name="email"
          type="email"
          required
          className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
        />
      </label>
      <label className="block text-sm font-medium text-ink">
        {labels.username}
        <input
          name="username"
          className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
        />
      </label>
      <label className="block text-sm font-medium text-ink">
        {labels.employeeNumber}
        <input
          name="employeeNumber"
          className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
        />
      </label>
      <label className="block text-sm font-medium text-ink">
        {labels.category}
        <select
          name="category"
          defaultValue="ADMIN_STAFF"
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
          required
          className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
        />
      </label>
      <label className="block text-sm font-medium text-ink">
        {labels.nameAr}
        <input
          name="nameAr"
          className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
        />
      </label>
      <label className="block text-sm font-medium text-ink">
        {labels.password}
        <input
          name="password"
          type="password"
          autoComplete="new-password"
          required
          className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
        />
      </label>
      <label className="flex items-center gap-2 self-end text-sm text-ink/75">
        <input name="mustChangePassword" type="checkbox" defaultChecked />{' '}
        {labels.mustChangePassword}
      </label>
      <label className="block text-sm font-medium text-ink">
        {labels.roleCodes}
        <select
          name="roleCodes"
          multiple
          size={Math.min(6, Math.max(3, roles.length))}
          className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
        >
          {roles.map((role) => (
            <option key={role.code} value={role.code}>
              {role.code}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm font-medium text-ink">
        {labels.branchCodes}
        <select
          name="branchCodes"
          multiple
          size={Math.min(6, Math.max(3, branches.length))}
          className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
        >
          {branches.map((branch) => (
            <option key={branch.code} value={branch.code}>
              {branch.code}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm font-medium text-ink">
        {labels.defaultBranch}
        <select
          name="defaultBranchCode"
          className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
        >
          <option value="">{labels.none}</option>
          {branches.map((branch) => (
            <option key={branch.code} value={branch.code}>
              {branch.code}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm font-medium text-ink">
        {labels.profile}
        <select
          name="personProfileId"
          defaultValue={initialProfileId ?? ''}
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
      <label className="flex items-center gap-2 text-sm text-ink/75">
        <input name="allBranches" type="checkbox" /> {labels.allBranches}
      </label>
      {error ? <p className="text-sm text-red-700 md:col-span-2">{error}</p> : null}
      <button
        type="submit"
        disabled={submitting}
        className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-60 md:col-span-2"
      >
        {submitting ? labels.creating : labels.createUser}
      </button>
    </form>
  );
}
