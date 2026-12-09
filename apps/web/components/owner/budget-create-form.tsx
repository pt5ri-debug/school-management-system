'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { adminApi, value } from '@/components/admin/api';
import type { OwnerLabels } from './labels';

type Option = { value: string; label: string };
type Line = { code: string; nameEn: string; nameAr: string; amountMinor: string };

export function OwnerBudgetCreateForm({
  csrfToken,
  labels,
  locale,
  branches,
  currencies,
  academicYears,
  defaultBranchId,
}: {
  csrfToken: string | null;
  labels: OwnerLabels;
  locale: 'ar' | 'en';
  branches: Option[];
  currencies: Option[];
  academicYears: Option[];
  defaultBranchId: string | null;
}) {
  const router = useRouter();
  const [lines, setLines] = useState<Line[]>([
    { code: '', nameEn: '', nameAr: '', amountMinor: '' },
  ]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function updateLine(index: number, field: keyof Line, valueText: string) {
    setLines((current) =>
      current.map((line, lineIndex) =>
        lineIndex === index ? { ...line, [field]: valueText } : line,
      ),
    );
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body: Record<string, unknown> = {
      branchId: value(form, 'branchId'),
      fiscalYear: Number(value(form, 'fiscalYear')),
      nameEn: value(form, 'nameEn'),
      nameAr: value(form, 'nameAr'),
      currencyCode: value(form, 'currencyCode'),
      lines: lines
        .filter((line) => line.code.trim())
        .map((line) => ({
          code: line.code.trim().toUpperCase(),
          nameEn: line.nameEn.trim(),
          nameAr: line.nameAr.trim(),
          amountMinor: Number(line.amountMinor || 0),
        })),
    };
    for (const key of ['academicYearId', 'notes']) {
      const item = value(form, key);
      if (item) body[key] = item;
    }
    setPending(true);
    setError(null);
    try {
      const result = (await adminApi('/api/v1/admin/owner/budgets', 'POST', csrfToken, body)) as {
        budget?: { id?: string };
      };
      router.push(`/${locale}/admin/owner/budgets/${result.budget?.id ?? ''}`);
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
          <span className="font-medium text-ink">{labels.fiscalYear}</span>
          <input
            name="fiscalYear"
            type="number"
            required
            min={2000}
            max={2200}
            defaultValue={new Date().getFullYear()}
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          />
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
          <span className="font-medium text-ink">Academic year</span>
          <select
            name="academicYearId"
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          >
            <option value="">—</option>
            {academicYears.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-medium text-ink">{labels.titleEn}</span>
          <input
            name="nameEn"
            required
            minLength={2}
            maxLength={160}
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          />
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-medium text-ink">{labels.titleAr}</span>
          <input
            name="nameAr"
            required
            minLength={2}
            maxLength={160}
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          />
        </label>
      </div>
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-ink">{labels.addLine}</h3>
          <button
            type="button"
            onClick={() =>
              setLines((current) => [
                ...current,
                { code: '', nameEn: '', nameAr: '', amountMinor: '' },
              ])
            }
            className="rounded-lg border border-ink/15 px-3 py-1 text-sm font-medium"
          >
            + {labels.addLine}
          </button>
        </div>
        {lines.map((line, index) => (
          <div key={index} className="grid gap-2 sm:grid-cols-4">
            <input
              placeholder={labels.lineCode}
              value={line.code}
              onChange={(event) => updateLine(index, 'code', event.target.value)}
              required
              className="rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
            />
            <input
              placeholder={labels.lineNameEn}
              value={line.nameEn}
              onChange={(event) => updateLine(index, 'nameEn', event.target.value)}
              required
              className="rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
            />
            <input
              placeholder={labels.lineNameAr}
              value={line.nameAr}
              onChange={(event) => updateLine(index, 'nameAr', event.target.value)}
              required
              className="rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
            />
            <input
              placeholder={labels.amount}
              type="number"
              min={0}
              value={line.amountMinor}
              onChange={(event) => updateLine(index, 'amountMinor', event.target.value)}
              required
              className="rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
            />
          </div>
        ))}
      </div>
      <label className="block space-y-1 text-sm">
        <span className="font-medium text-ink">{labels.notes}</span>
        <textarea
          name="notes"
          rows={3}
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
