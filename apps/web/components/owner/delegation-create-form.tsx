'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { adminApi, value } from '@/components/admin/api';
import type { OwnerLabels } from './labels';

type Option = { value: string; label: string };

export function OwnerDelegationCreateForm({
  csrfToken,
  labels,
  users,
  categories,
  branches,
  currencies,
}: {
  csrfToken: string | null;
  labels: OwnerLabels;
  users: Option[];
  categories: Option[];
  branches: Option[];
  currencies: Option[];
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body: Record<string, unknown> = {
      delegateUserId: value(form, 'delegateUserId'),
      allBranches: value(form, 'allBranches') === 'yes',
      startsAt: value(form, 'startsAt'),
      endsAt: value(form, 'endsAt'),
    };
    for (const key of ['categoryCode', 'requestType', 'branchId', 'currencyCode', 'notes']) {
      const item = value(form, key);
      if (item) body[key] = item;
    }
    const maxAmount = value(form, 'maxAmountMinor');
    if (maxAmount) body.maxAmountMinor = Number(maxAmount);
    setPending(true);
    setError(null);
    setSuccess(null);
    try {
      await adminApi('/api/v1/admin/owner/delegations', 'POST', csrfToken, body);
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
      className="space-y-4 rounded-2xl border border-ink/10 bg-card p-6 shadow-sm"
    >
      {error ? <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{error}</p> : null}
      {success ? (
        <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{success}</p>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-1 text-sm">
          <span className="font-medium text-ink">{labels.delegate}</span>
          <select
            name="delegateUserId"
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
        <label className="space-y-1 text-sm">
          <span className="font-medium text-ink">{labels.category}</span>
          <select
            name="categoryCode"
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          >
            <option value="">—</option>
            {categories.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-medium text-ink">{labels.requestType}</span>
          <input
            name="requestType"
            maxLength={80}
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          />
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-medium text-ink">{labels.branch}</span>
          <select
            name="branchId"
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          >
            <option value="">—</option>
            {branches.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-medium text-ink">{labels.allBranches}</span>
          <select
            name="allBranches"
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          >
            <option value="no">—</option>
            <option value="yes">{labels.allBranches}</option>
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-medium text-ink">{labels.maxAmount}</span>
          <input
            name="maxAmountMinor"
            type="number"
            min={0}
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          />
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-medium text-ink">{labels.currency}</span>
          <select
            name="currencyCode"
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          >
            <option value="">—</option>
            {currencies.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-medium text-ink">{labels.startsAt}</span>
          <input
            name="startsAt"
            type="datetime-local"
            required
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          />
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-medium text-ink">{labels.endsAt}</span>
          <input
            name="endsAt"
            type="datetime-local"
            required
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          />
        </label>
      </div>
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
        {pending ? '…' : labels.create}
      </button>
    </form>
  );
}
