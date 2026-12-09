'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { adminApi, value } from '@/components/admin/api';
import type { OwnerLabels } from './labels';

export function OwnerBudgetActions({
  budgetId,
  status,
  lines,
  csrfToken,
  labels,
  locale,
}: {
  budgetId: string;
  status: string;
  lines: Array<{
    id: string;
    code: string;
    nameEn: string;
    nameAr: string;
    availableMinor: number;
  }>;
  csrfToken: string | null;
  labels: OwnerLabels;
  locale: 'ar' | 'en';
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function call(path: string, method: string, body?: unknown) {
    setPending(true);
    setError(null);
    setSuccess(null);
    try {
      await adminApi(path, method, csrfToken, body);
      setSuccess(labels.saved);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : labels.failed);
    } finally {
      setPending(false);
    }
  }

  async function submitBudget() {
    await call(`/api/v1/admin/owner/budgets/${budgetId}/submit`, 'POST');
  }

  async function revise() {
    const result = (await adminApi(
      `/api/v1/admin/owner/budgets/${budgetId}/revise`,
      'POST',
      csrfToken,
    )) as {
      budget?: { id?: string };
    };
    if (result.budget?.id) router.push(`/${locale}/admin/owner/budgets/${result.budget.id}`);
  }

  async function createTransfer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body = {
      fromLineId: value(form, 'fromLineId'),
      toLineId: value(form, 'toLineId'),
      amountMinor: Number(value(form, 'amountMinor')),
      reason: value(form, 'reason'),
    };
    setPending(true);
    setError(null);
    setSuccess(null);
    try {
      const result = (await adminApi(
        `/api/v1/admin/owner/budgets/${budgetId}/transfers`,
        'POST',
        csrfToken,
        body,
      )) as {
        transfer?: { id?: string };
      };
      if (value(form, 'submitNow') === 'yes' && result.transfer?.id) {
        await adminApi(
          `/api/v1/admin/owner/budget-transfers/${result.transfer.id}/submit`,
          'POST',
          csrfToken,
        );
      }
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
    <div className="space-y-4">
      {error ? <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{error}</p> : null}
      {success ? (
        <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{success}</p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {status === 'DRAFT' ? (
          <button
            type="button"
            onClick={submitBudget}
            disabled={pending}
            className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {labels.submitBudget}
          </button>
        ) : null}
        {status === 'APPROVED' ? (
          <button
            type="button"
            onClick={revise}
            disabled={pending}
            className="rounded-xl border border-ink/15 px-4 py-2 text-sm font-semibold text-ink/80 disabled:opacity-50"
          >
            {labels.reviseBudget}
          </button>
        ) : null}
      </div>
      {status === 'APPROVED' ? (
        <form
          onSubmit={createTransfer}
          className="space-y-3 rounded-2xl border border-ink/10 bg-card p-5 shadow-sm"
        >
          <h3 className="text-sm font-semibold text-ink">{labels.transfer}</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-sm">
              <span className="font-medium text-ink">{labels.fromLine}</span>
              <select
                name="fromLineId"
                required
                className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
              >
                <option value="">—</option>
                {lines.map((line) => (
                  <option key={line.id} value={line.id}>
                    {line.code} · {line.nameEn} · {line.availableMinor}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-sm">
              <span className="font-medium text-ink">{labels.toLine}</span>
              <select
                name="toLineId"
                required
                className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
              >
                <option value="">—</option>
                {lines.map((line) => (
                  <option key={line.id} value={line.id}>
                    {line.code} · {line.nameEn}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-sm">
              <span className="font-medium text-ink">{labels.amount}</span>
              <input
                name="amountMinor"
                type="number"
                min={1}
                required
                className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
              />
            </label>
            <label className="space-y-1 text-sm">
              <span className="font-medium text-ink">{labels.submitBudget}</span>
              <select
                name="submitNow"
                className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
              >
                <option value="no">—</option>
                <option value="yes">{labels.submit}</option>
              </select>
            </label>
          </div>
          <label className="block space-y-1 text-sm">
            <span className="font-medium text-ink">{labels.reason}</span>
            <textarea
              name="reason"
              required
              minLength={3}
              rows={2}
              className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
            />
          </label>
          <button
            type="submit"
            disabled={pending}
            className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {labels.transfer}
          </button>
        </form>
      ) : null}
    </div>
  );
}
