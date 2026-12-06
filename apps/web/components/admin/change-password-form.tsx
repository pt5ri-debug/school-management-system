'use client';

import { useState } from 'react';
import type { Dictionary } from '@sms/i18n';
import { adminApi, value } from './api';

export function ChangePasswordForm({
  csrfToken,
  labels,
}: {
  csrfToken: string | null;
  labels: Dictionary['auth'];
}) {
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSubmitting(true);
    setError(null);
    setMessage(null);
    try {
      await adminApi('/api/v1/auth/password', 'POST', csrfToken, {
        currentPassword: value(form, 'currentPassword'),
        newPassword: value(form, 'newPassword'),
      });
      setMessage(labels.passwordUpdated);
      window.location.reload();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : labels.genericError);
    } finally {
      setSubmitting(false);
    }
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="block text-sm font-medium text-ink">
        {labels.currentPassword}
        <input
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          required
          className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
        />
      </label>
      <label className="block text-sm font-medium text-ink">
        {labels.newPassword}
        <input
          name="newPassword"
          type="password"
          autoComplete="new-password"
          required
          minLength={12}
          className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
        />
      </label>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      {message ? <p className="text-sm text-green-700">{message}</p> : null}
      <button
        type="submit"
        disabled={submitting}
        className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
      >
        {submitting ? labels.submitting : labels.updatePassword}
      </button>
    </form>
  );
}
