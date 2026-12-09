'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { adminApi, value } from '@/components/admin/api';
import type { OwnerLabels } from './labels';

type Option = { value: string; label: string };

export function OwnerApprovalCreateForm({
  csrfToken,
  labels,
  locale,
  branches,
  categories,
  currencies,
  budgetLines,
  departments,
  employees,
  defaultBranchId,
}: {
  csrfToken: string | null;
  labels: OwnerLabels;
  locale: 'ar' | 'en';
  branches: Option[];
  categories: Array<Option & { requiresBudget: boolean }>;
  currencies: Option[];
  budgetLines: Array<Option & { currencyCode: string }>;
  departments: Option[];
  employees: Option[];
  defaultBranchId: string | null;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [categoryCode, setCategoryCode] = useState(categories[0]?.value ?? '');

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const amount = value(form, 'amountMinor');
    const body: Record<string, unknown> = {
      categoryCode,
      branchId: value(form, 'branchId'),
      requestType: value(form, 'requestType'),
      descriptionEn: value(form, 'descriptionEn'),
      justification: value(form, 'justification'),
      submit: true,
    };
    for (const key of [
      'descriptionAr',
      'currencyCode',
      'budgetLineId',
      'departmentId',
      'subjectEmployeeId',
      'dueDate',
    ]) {
      const item = value(form, key);
      if (item) body[key] = item;
    }
    if (amount) body.amountMinor = Number(amount);
    setPending(true);
    setError(null);
    try {
      const result = (await adminApi('/api/v1/admin/owner/approvals', 'POST', csrfToken, body)) as {
        request?: { id?: string };
      };
      router.push(`/${locale}/admin/owner/approvals/${result.request?.id ?? ''}`);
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
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-1 text-sm">
          <span className="font-medium text-ink">{labels.category}</span>
          <select
            value={categoryCode}
            onChange={(event) => setCategoryCode(event.target.value)}
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          >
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
            required
            defaultValue={defaultBranchId ?? ''}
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
          <span className="font-medium text-ink">{labels.requestType}</span>
          <input
            name="requestType"
            required
            minLength={2}
            maxLength={80}
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          />
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-medium text-ink">{labels.amount}</span>
          <input
            name="amountMinor"
            type="number"
            min={0}
            step={1}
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
          <span className="font-medium text-ink">{labels.budgetLine}</span>
          <select
            name="budgetLineId"
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          >
            <option value="">—</option>
            {budgetLines.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-medium text-ink">{labels.department}</span>
          <select
            name="departmentId"
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          >
            <option value="">—</option>
            {departments.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-medium text-ink">{labels.assignedTo}</span>
          <select
            name="subjectEmployeeId"
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          >
            <option value="">—</option>
            {employees.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-medium text-ink">{labels.dueDate}</span>
          <input
            name="dueDate"
            type="date"
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          />
        </label>
      </div>
      <label className="block space-y-1 text-sm">
        <span className="font-medium text-ink">{labels.descriptionEn}</span>
        <input
          name="descriptionEn"
          required
          minLength={3}
          maxLength={2000}
          className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
        />
      </label>
      <label className="block space-y-1 text-sm">
        <span className="font-medium text-ink">{labels.descriptionAr}</span>
        <input
          name="descriptionAr"
          maxLength={2000}
          className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
        />
      </label>
      <label className="block space-y-1 text-sm">
        <span className="font-medium text-ink">{labels.justification}</span>
        <textarea
          name="justification"
          required
          minLength={10}
          maxLength={4000}
          rows={4}
          className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
        />
      </label>
      <button
        type="submit"
        disabled={pending}
        className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
      >
        {pending ? '…' : labels.submit}
      </button>
    </form>
  );
}
