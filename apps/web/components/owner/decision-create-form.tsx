'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { adminApi, value, values } from '@/components/admin/api';
import type { OwnerLabels } from './labels';

type Option = { value: string; label: string };

export function OwnerDecisionCreateForm({
  csrfToken,
  labels,
  locale,
  branches,
  users,
  defaultBranchId,
}: {
  csrfToken: string | null;
  labels: OwnerLabels;
  locale: 'ar' | 'en';
  branches: Option[];
  users: Option[];
  defaultBranchId: string | null;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body: Record<string, unknown> = {
      allBranches: value(form, 'allBranches') === 'yes',
      titleEn: value(form, 'titleEn'),
      titleAr: value(form, 'titleAr'),
      bodyEn: value(form, 'bodyEn'),
      bodyAr: value(form, 'bodyAr'),
      priority: value(form, 'priority') || 'NORMAL',
      scopeBranchIds: values(form, 'scopeBranchIds'),
      scopeDepartmentIds: [],
    };
    for (const key of ['branchId', 'assignedToUserId', 'effectiveDate', 'dueDate']) {
      const item = value(form, key);
      if (item) body[key] = item;
    }
    setPending(true);
    setError(null);
    try {
      const result = (await adminApi('/api/v1/admin/owner/decisions', 'POST', csrfToken, body)) as {
        decision?: { id?: string };
      };
      router.push(`/${locale}/admin/owner/decisions/${result.decision?.id ?? ''}`);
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
          <span className="font-medium text-ink">{labels.branch}</span>
          <select
            name="branchId"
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
          <span className="font-medium text-ink">{labels.priority}</span>
          <select
            name="priority"
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          >
            <option value="NORMAL">NORMAL</option>
            <option value="LOW">LOW</option>
            <option value="HIGH">HIGH</option>
            <option value="URGENT">URGENT</option>
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-medium text-ink">{labels.assignedTo}</span>
          <select
            name="assignedToUserId"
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
          <span className="font-medium text-ink">{labels.effectiveDate}</span>
          <input
            name="effectiveDate"
            type="date"
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          />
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
        <span className="font-medium text-ink">{labels.titleEn}</span>
        <input
          name="titleEn"
          required
          minLength={3}
          maxLength={300}
          className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
        />
      </label>
      <label className="block space-y-1 text-sm">
        <span className="font-medium text-ink">{labels.titleAr}</span>
        <input
          name="titleAr"
          required
          minLength={3}
          maxLength={300}
          className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
        />
      </label>
      <label className="block space-y-1 text-sm">
        <span className="font-medium text-ink">{labels.bodyEn}</span>
        <textarea
          name="bodyEn"
          required
          minLength={10}
          rows={4}
          className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
        />
      </label>
      <label className="block space-y-1 text-sm">
        <span className="font-medium text-ink">{labels.bodyAr}</span>
        <textarea
          name="bodyAr"
          required
          minLength={10}
          rows={4}
          className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
        />
      </label>
      <fieldset className="space-y-2 text-sm">
        <legend className="font-medium text-ink">{labels.scope}</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {branches.map((option) => (
            <label key={option.value} className="flex items-center gap-2">
              <input type="checkbox" name="scopeBranchIds" value={option.value} />
              {option.label}
            </label>
          ))}
        </div>
      </fieldset>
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
