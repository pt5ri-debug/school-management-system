'use client';

import { useState } from 'react';
import type { Dictionary, Locale } from '@sms/i18n';

export function SetupForm({ locale, labels }: { locale: Locale; labels: Dictionary['auth'] }) {
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch('/api/v1/auth/setup', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-bootstrap-token': String(form.get('bootstrapToken') ?? ''),
        },
        credentials: 'same-origin',
        body: JSON.stringify({
          organization: {
            slug: String(form.get('organizationSlug') ?? ''),
            nameEn: String(form.get('organizationNameEn') ?? ''),
            nameAr: String(form.get('organizationNameAr') ?? ''),
            baseCurrencyCode: String(form.get('baseCurrencyCode') ?? ''),
          },
          branch: {
            code: String(form.get('branchCode') ?? ''),
            nameEn: String(form.get('branchNameEn') ?? ''),
            nameAr: String(form.get('branchNameAr') ?? ''),
          },
          admin: {
            email: String(form.get('email') ?? ''),
            nameEn: String(form.get('nameEn') ?? ''),
            nameAr: String(form.get('nameAr') ?? ''),
            password: String(form.get('password') ?? ''),
          },
        }),
      });
      const body = (await response.json().catch(() => ({}))) as { message?: string };
      if (!response.ok) {
        throw new Error(body.message || labels.genericError);
      }
      window.location.assign(`/${locale}/login?setup=1`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : labels.genericError);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
      <label className="block text-sm font-medium text-ink sm:col-span-2">
        {labels.setupToken}
        <input
          name="bootstrapToken"
          type="password"
          autoComplete="off"
          required
          className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm outline-none focus:border-brand"
        />
        <span className="mt-1 block text-xs font-normal text-ink/55">{labels.setupTokenHint}</span>
      </label>
      <label className="block text-sm font-medium text-ink">
        {labels.organizationSlug}
        <input
          name="organizationSlug"
          required
          className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm outline-none focus:border-brand"
        />
      </label>
      <label className="block text-sm font-medium text-ink">
        {labels.baseCurrency}
        <input
          name="baseCurrencyCode"
          defaultValue="SAR"
          maxLength={3}
          required
          className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm uppercase outline-none focus:border-brand"
        />
      </label>
      <label className="block text-sm font-medium text-ink">
        {labels.nameEn}
        <input
          name="organizationNameEn"
          required
          className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm outline-none focus:border-brand"
        />
      </label>
      <label className="block text-sm font-medium text-ink">
        {labels.nameAr}
        <input
          name="organizationNameAr"
          required
          className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm outline-none focus:border-brand"
        />
      </label>
      <label className="block text-sm font-medium text-ink">
        {labels.branchCode}
        <input
          name="branchCode"
          required
          className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm outline-none focus:border-brand"
        />
      </label>
      <label className="block text-sm font-medium text-ink">
        {labels.nameEn}
        <input
          name="branchNameEn"
          required
          className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm outline-none focus:border-brand"
        />
      </label>
      <label className="block text-sm font-medium text-ink">
        {labels.nameAr}
        <input
          name="branchNameAr"
          required
          className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm outline-none focus:border-brand"
        />
      </label>
      <label className="block text-sm font-medium text-ink sm:col-span-2">
        {labels.adminAccount}
        <input
          name="email"
          type="email"
          required
          className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm outline-none focus:border-brand"
        />
      </label>
      <label className="block text-sm font-medium text-ink">
        {labels.nameEn}
        <input
          name="nameEn"
          required
          className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm outline-none focus:border-brand"
        />
      </label>
      <label className="block text-sm font-medium text-ink">
        {labels.nameAr}
        <input
          name="nameAr"
          required
          className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm outline-none focus:border-brand"
        />
      </label>
      <label className="block text-sm font-medium text-ink sm:col-span-2">
        {labels.password}
        <input
          name="password"
          type="password"
          autoComplete="new-password"
          required
          className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm outline-none focus:border-brand"
        />
      </label>
      {error ? <p className="text-sm text-red-700 sm:col-span-2">{error}</p> : null}
      <button
        type="submit"
        disabled={submitting}
        className="rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-dark disabled:opacity-60 sm:col-span-2"
      >
        {submitting ? labels.creating : labels.createAdmin}
      </button>
    </form>
  );
}
