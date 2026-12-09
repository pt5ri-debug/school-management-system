'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { Dictionary, Locale } from '@sms/i18n';

type WidgetKey = string;

export interface DashboardWidgetOption {
  key: WidgetKey;
  labelEn: string;
  labelAr: string;
  kind: 'owner' | 'system' | 'workspace' | 'self-service';
}

export function DashboardPreferencesForm({
  locale,
  labels,
  csrfToken,
  options,
  initialWidgets,
  initialOrder,
  initialBranchId,
  branches,
}: {
  locale: Locale;
  labels: Dictionary['dashboard'];
  csrfToken: string;
  options: DashboardWidgetOption[];
  initialWidgets: WidgetKey[];
  initialOrder: WidgetKey[];
  initialBranchId: string | null;
  branches: Array<{ id: string; nameEn: string; nameAr: string }>;
}) {
  const router = useRouter();
  const allKeys = useMemo(() => options.map((option) => option.key), [options]);
  const [selected, setSelected] = useState<Set<WidgetKey>>(
    () => new Set(initialWidgets.length > 0 ? initialWidgets : allKeys),
  );
  const [order, setOrder] = useState<WidgetKey[]>(() =>
    initialOrder.length > 0 ? initialOrder : allKeys,
  );
  const [branchId, setBranchId] = useState(initialBranchId ?? '');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const selectedOrder = order.filter((key) => selected.has(key));
  for (const key of allKeys) {
    if (selected.has(key) && !selectedOrder.includes(key)) selectedOrder.push(key);
  }

  function toggle(key: WidgetKey) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function move(key: WidgetKey, direction: -1 | 1) {
    setOrder((current) => {
      const next = [...current];
      const index = next.indexOf(key);
      const target = index + direction;
      if (index === -1 || target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target] as WidgetKey, next[index] as WidgetKey];
      return next;
    });
  }

  async function save() {
    setSaving(true);
    setMessage('');
    setError('');
    try {
      const response = await fetch('/api/v1/admin/dashboard/preferences', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-csrf-token': csrfToken,
        },
        body: JSON.stringify({
          widgets: selectedOrder,
          order: selectedOrder,
          defaultBranchId: branchId || null,
        }),
      });
      const payload = (await response.json().catch(() => ({}))) as { message?: string };
      if (!response.ok) throw new Error(payload.message ?? labels.noPermission);
      setMessage(labels.saved);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : labels.noPermission);
    } finally {
      setSaving(false);
    }
  }

  return (
    <details className="rounded-2xl border border-ink/10 bg-card p-5 shadow-sm">
      <summary className="cursor-pointer text-sm font-semibold text-ink">
        {labels.personalization}
      </summary>
      <p className="mt-2 text-xs text-ink/55">{labels.personalizationHint}</p>
      <div className="mt-4 grid gap-5 lg:grid-cols-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-ink/50">
            {labels.widgets}
          </p>
          <ul className="mt-2 space-y-2">
            {options.map((option) => (
              <li key={option.key}>
                <label className="flex items-center gap-2 text-sm text-ink/75">
                  <input
                    type="checkbox"
                    checked={selected.has(option.key)}
                    onChange={() => toggle(option.key)}
                  />
                  {locale === 'ar' ? option.labelAr : option.labelEn}
                </label>
              </li>
            ))}
          </ul>
          <label className="mt-4 block text-sm font-medium text-ink">
            {labels.defaultBranch}
            <select
              value={branchId}
              onChange={(event) => setBranchId(event.target.value)}
              className="mt-1 w-full rounded-xl border border-ink/15 bg-white px-3 py-2 text-sm"
            >
              <option value="">{labels.noDefaultBranch}</option>
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {locale === 'ar' ? branch.nameAr : branch.nameEn}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-ink/50">
            {labels.order}
          </p>
          <ol className="mt-2 space-y-2">
            {selectedOrder.map((key) => {
              const option = options.find((item) => item.key === key);
              if (!option) return null;
              return (
                <li
                  key={key}
                  className="flex items-center justify-between gap-2 rounded-xl border border-ink/10 px-3 py-2 text-sm"
                >
                  <span>{locale === 'ar' ? option.labelAr : option.labelEn}</span>
                  <span className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => move(key, -1)}
                      className="rounded-lg border border-ink/10 px-2 py-1 text-xs"
                      aria-label={`${labels.moveUp}: ${option.labelEn}`}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      onClick={() => move(key, 1)}
                      className="rounded-lg border border-ink/10 px-2 py-1 text-xs"
                      aria-label={`${labels.moveDown}: ${option.labelEn}`}
                    >
                      ↓
                    </button>
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => void save()}
          disabled={saving}
          className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
        >
          {saving ? labels.saving : labels.save}
        </button>
        {message ? <p className="text-sm text-emerald-700">{message}</p> : null}
        {error ? <p className="text-sm text-rose-700">{error}</p> : null}
      </div>
    </details>
  );
}
