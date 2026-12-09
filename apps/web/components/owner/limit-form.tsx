'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { adminApi, value } from '@/components/admin/api';
import type { OwnerLabels } from './labels';

export function OwnerLimitCreateForm({
  csrfToken,
  labels,
  categories,
  currencies,
  branches,
}: {
  csrfToken: string | null;
  labels: OwnerLabels;
  categories: Array<{ value: string; label: string }>;
  currencies: Array<{ value: string; label: string }>;
  branches: Array<{ value: string; label: string }>;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body: Record<string, unknown> = {
      currencyCode: value(form, 'currencyCode'),
      approverRole: value(form, 'approverRole') || 'DELEGATE',
    };
    for (const key of ['branchId', 'categoryCode', 'requestType', 'periodStart', 'periodEnd']) {
      const item = value(form, key);
      if (item) body[key] = item;
    }
    const maxAmount = value(form, 'maxAmountMinor');
    if (maxAmount) body.maxAmountMinor = Number(maxAmount);
    setPending(true);
    setError(null);
    setSuccess(null);
    try {
      await adminApi('/api/v1/admin/owner/limits', 'POST', csrfToken, body);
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
      <h3 className="text-sm font-semibold text-ink">{labels.addLimit}</h3>
      {error ? <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{error}</p> : null}
      {success ? (
        <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{success}</p>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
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
          <span className="font-medium text-ink">{labels.currency}</span>
          <select
            name="currencyCode"
            required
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
          <span className="font-medium text-ink">{labels.maxAmount}</span>
          <input
            name="maxAmountMinor"
            type="number"
            min={0}
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          />
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-medium text-ink">{labels.startsAt}</span>
          <input
            name="periodStart"
            type="date"
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          />
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-medium text-ink">{labels.endsAt}</span>
          <input
            name="periodEnd"
            type="date"
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          />
        </label>
      </div>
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
