'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { adminApi, value } from '@/components/admin/api';
import type { OwnerLabels } from './labels';

export function OwnerAuthorityGrantForm({
  csrfToken,
  labels,
  users,
}: {
  csrfToken: string | null;
  labels: OwnerLabels;
  users: Array<{ value: string; label: string }>;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body: Record<string, unknown> = { userId: value(form, 'userId') };
    const notes = value(form, 'notes');
    if (notes) body.notes = notes;
    setPending(true);
    setError(null);
    setSuccess(null);
    try {
      await adminApi('/api/v1/admin/owner/authority', 'POST', csrfToken, body);
      setSuccess(labels.saved);
      event.currentTarget.reset();
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : labels.failed);
    } finally {
      setPending(false);
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      className="space-y-3 rounded-2xl border border-ink/10 bg-card p-5 shadow-sm"
    >
      <h3 className="text-sm font-semibold text-ink">{labels.grant}</h3>
      {error ? <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{error}</p> : null}
      {success ? (
        <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{success}</p>
      ) : null}
      <label className="block space-y-1 text-sm">
        <span className="font-medium text-ink">{labels.user}</span>
        <select
          name="userId"
          required
          className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
        >
          <option value="">—</option>
          {users.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      <label className="block space-y-1 text-sm">
        <span className="font-medium text-ink">{labels.notes}</span>
        <textarea
          name="notes"
          rows={2}
          maxLength={4000}
          className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
        />
      </label>
      <button
        type="submit"
        disabled={pending}
        className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
      >
        {pending ? '…' : labels.grant}
      </button>
    </form>
  );
}

export function OwnerAuthorityRevokeButton({
  userId,
  csrfToken,
  labels,
}: {
  userId: string;
  csrfToken: string | null;
  labels: OwnerLabels;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function revoke() {
    if (!reason.trim()) {
      setError(labels.reason);
      return;
    }
    setPending(true);
    setError(null);
    try {
      await adminApi(`/api/v1/admin/owner/authority/${userId}/revoke`, 'POST', csrfToken, {
        reason,
      });
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : labels.failed);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex gap-2">
        <input
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder={labels.reason}
          className="w-40 rounded-lg border border-ink/15 px-2 py-1 text-xs"
        />
        <button
          type="button"
          onClick={revoke}
          disabled={pending}
          className="rounded-lg border border-rose-200 px-2 py-1 text-xs font-semibold text-rose-800 disabled:opacity-50"
        >
          {labels.revoke}
        </button>
      </div>
      {error ? <p className="text-xs text-rose-700">{error}</p> : null}
    </div>
  );
}
