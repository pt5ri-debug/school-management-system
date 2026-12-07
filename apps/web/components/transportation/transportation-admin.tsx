'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition, type FormEvent, type ReactNode } from 'react';
import type { Dictionary } from '@sms/i18n';
import type { TransportationPageOptions } from '@/lib/transportation/page-options';

type Locale = 'en' | 'ar';
export type FieldDef = {
  name: string;
  label: string;
  type?: 'text' | 'number' | 'date' | 'time' | 'email' | 'textarea' | 'select' | 'checkbox';
  required?: boolean;
  defaultValue?: string | number | boolean;
  placeholder?: string;
  step?: string;
  options?: Array<{ value: string; label: string }>;
  help?: string;
  emptyAsNull?: boolean;
};

async function send(
  endpoint: string,
  method: 'POST' | 'PATCH' | 'PUT',
  csrfToken: string,
  body: Record<string, unknown>,
) {
  const response = await fetch(endpoint, {
    method,
    headers: { 'content-type': 'application/json', 'x-csrf-token': csrfToken },
    body: JSON.stringify(body),
  });
  const data = (await response.json().catch(() => ({}))) as { message?: string; error?: string };
  if (!response.ok) throw new Error(data.message ?? data.error ?? 'Request failed');
  return data;
}

export function isoDate(value: Date | string | null | undefined): string {
  if (!value) return '';
  return new Date(value).toISOString().slice(0, 10);
}

export function isoDateTime(value: Date | string | null | undefined): string {
  if (!value) return '';
  return new Date(value).toISOString().slice(0, 16);
}

export function money(value: number | null | undefined, currency: string | null | undefined) {
  if (value === null || value === undefined) return '—';
  return `${(value / 100).toFixed(2)} ${currency ?? ''}`.trim();
}

export function labelName(row: { nameEn: string; nameAr?: string | null }, locale: Locale): string {
  return locale === 'ar' ? (row.nameAr ?? row.nameEn) : row.nameEn;
}

export function studentName(
  student: { studentNumber: string; personProfile: { nameEn: string; nameAr: string | null } },
  locale: Locale,
) {
  return `${student.studentNumber} — ${labelName(student.personProfile, locale)}`;
}

export function ActionForm({
  endpoint,
  method = 'POST',
  fields,
  submitLabel,
  csrfToken,
  successMessage,
  hidden,
  columns = 2,
  children,
}: {
  endpoint: string;
  method?: 'POST' | 'PATCH' | 'PUT';
  fields: FieldDef[];
  submitLabel: string;
  csrfToken: string;
  successMessage: string;
  hidden?: Record<string, unknown>;
  columns?: 1 | 2 | 3;
  children?: ReactNode;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    const form = event.currentTarget;
    const formData = new FormData(form);
    const body: Record<string, unknown> = { ...hidden };
    for (const field of fields) {
      if (field.type === 'checkbox') {
        body[field.name] = formData.get(field.name) === 'on';
        continue;
      }
      const raw = formData.get(field.name);
      if (typeof raw !== 'string' || raw.trim() === '') {
        if (field.emptyAsNull) body[field.name] = null;
        continue;
      }
      body[field.name] = field.type === 'number' ? Number(raw) : raw;
    }
    try {
      await send(endpoint, method, csrfToken, body);
      setMessage(successMessage);
      form.reset();
      startTransition(() => router.refresh());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Request failed');
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
      <div
        className={`grid gap-3 ${columns === 3 ? 'md:grid-cols-3' : columns === 2 ? 'md:grid-cols-2' : ''}`}
      >
        {fields.map((field) => (
          <label key={field.name} className="space-y-1 text-sm">
            <span className="font-medium text-slate-700">{field.label}</span>
            {field.type === 'textarea' ? (
              <textarea
                name={field.name}
                required={field.required}
                defaultValue={String(field.defaultValue ?? '')}
                placeholder={field.placeholder}
                rows={3}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            ) : field.type === 'select' ? (
              <select
                name={field.name}
                required={field.required}
                defaultValue={String(field.defaultValue ?? '')}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">—</option>
                {field.options?.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            ) : field.type === 'checkbox' ? (
              <input
                type="checkbox"
                name={field.name}
                defaultChecked={Boolean(field.defaultValue)}
                className="h-4 w-4 rounded border-slate-300"
              />
            ) : (
              <input
                type={field.type ?? 'text'}
                name={field.name}
                required={field.required}
                defaultValue={String(field.defaultValue ?? '')}
                placeholder={field.placeholder}
                step={field.step}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            )}
            {field.help ? <span className="block text-xs text-slate-500">{field.help}</span> : null}
          </label>
        ))}
      </div>
      {children}
      {error ? (
        <p className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>
      ) : null}
      {message ? (
        <p className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{message}</p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
      >
        {pending ? '…' : submitLabel}
      </button>
    </form>
  );
}

export function ActionButton({
  endpoint,
  label,
  csrfToken,
  body,
  tone = 'slate',
  confirmText,
}: {
  endpoint: string;
  label: string;
  csrfToken: string;
  body: Record<string, unknown>;
  tone?: 'slate' | 'green' | 'red' | 'amber';
  confirmText?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const tones = {
    slate: 'bg-slate-800 text-white',
    green: 'bg-emerald-700 text-white',
    red: 'bg-rose-700 text-white',
    amber: 'bg-amber-700 text-white',
  };
  async function run() {
    if (confirmText && !window.confirm(confirmText)) return;
    setError(null);
    try {
      await send(endpoint, 'POST', csrfToken, body);
      startTransition(() => router.refresh());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Request failed');
    }
  }
  return (
    <span className="inline-flex flex-col gap-1">
      <button
        type="button"
        onClick={run}
        disabled={pending}
        className={`rounded-md px-2.5 py-1.5 text-xs font-semibold disabled:opacity-50 ${tones[tone]}`}
      >
        {pending ? '…' : label}
      </button>
      {error ? <span className="max-w-44 text-xs text-rose-700">{error}</span> : null}
    </span>
  );
}

export function StatCard({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-2 text-2xl font-semibold text-slate-900">{value}</p>
    </div>
  );
}

export function Panel({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold text-slate-900">{title}</h2>
        {subtitle ? <p className="mt-1 text-sm text-slate-600">{subtitle}</p> : null}
      </div>
      {children}
    </section>
  );
}

export function Table({
  headers,
  rows,
  empty,
}: {
  headers: string[];
  rows: ReactNode[][];
  empty: string;
}) {
  if (rows.length === 0)
    return (
      <p className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-500">
        {empty}
      </p>
    );
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="min-w-full text-sm">
        <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
          <tr>
            {headers.map((header) => (
              <th key={header} className="px-3 py-2">
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((row, index) => (
            <tr key={index} className="align-top">
              {row.map((cell, cellIndex) => (
                <td key={cellIndex} className="px-3 py-2">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export type TransportationAdminProps = {
  locale: Locale;
  dictionary: Dictionary;
  csrfToken: string;
  options: TransportationPageOptions;
  dashboard: {
    settings: number;
    vehicles: Record<string, number>;
    activeRoutes: number;
    activeSubscriptions: number;
    todaysTrips: number;
    unresolvedTrips: number;
    openIncidents: number;
    pendingCharges: number;
  };
  permissions: {
    settingsManage: boolean;
    vehiclesManage: boolean;
    staffManage: boolean;
    routesManage: boolean;
    subscriptionsManage: boolean;
    subscriptionsApprove: boolean;
    tripsManage: boolean;
    movementsRecord: boolean;
    incidentsManage: boolean;
    incidentsReview: boolean;
    maintenanceManage: boolean;
    financeManage: boolean;
    reportsView: boolean;
    reportsExport: boolean;
  };
};

export function PromptActionButton({
  endpoint,
  label,
  csrfToken,
  action,
  tone = 'amber',
  promptLabel,
  success,
  field = 'reason',
}: {
  endpoint: string;
  label: string;
  csrfToken: string;
  action: string;
  tone?: 'slate' | 'green' | 'red' | 'amber';
  promptLabel: string;
  success?: string;
  field?: 'reason' | 'resolution';
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const tones = {
    slate: 'bg-slate-800 text-white',
    green: 'bg-emerald-700 text-white',
    red: 'bg-rose-700 text-white',
    amber: 'bg-amber-700 text-white',
  };
  async function run() {
    const reason = window.prompt(promptLabel);
    if (!reason) return;
    setError(null);
    try {
      await send(endpoint, 'POST', csrfToken, {
        action,
        reason,
        ...(field === 'resolution' ? { resolution: reason } : {}),
      });
      if (success) window.alert(success);
      startTransition(() => router.refresh());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Request failed');
    }
  }
  return (
    <span className="inline-flex flex-col gap-1">
      <button
        type="button"
        onClick={run}
        disabled={pending}
        className={`rounded-md px-2.5 py-1.5 text-xs font-semibold disabled:opacity-50 ${tones[tone]}`}
      >
        {pending ? '…' : label}
      </button>
      {error ? <span className="max-w-44 text-xs text-rose-700">{error}</span> : null}
    </span>
  );
}
