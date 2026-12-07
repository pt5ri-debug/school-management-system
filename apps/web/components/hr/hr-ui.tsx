'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, useTransition, type FormEvent, type ReactNode } from 'react';
import type { Dictionary } from '@sms/i18n';

type Locale = 'en' | 'ar';

export type HrField = {
  name: string;
  label: string;
  type?:
    | 'text'
    | 'number'
    | 'date'
    | 'datetime-local'
    | 'time'
    | 'email'
    | 'textarea'
    | 'select'
    | 'checkbox';
  required?: boolean;
  defaultValue?: string | number | boolean;
  placeholder?: string;
  step?: string;
  options?: Array<{ value: string; label: string }>;
  help?: string;
  emptyAsNull?: boolean;
  min?: number;
  max?: number;
};

export async function sendHr(
  endpoint: string,
  method: 'POST' | 'PATCH' | 'PUT',
  csrfToken: string,
  body: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const response = await fetch(endpoint, {
    method,
    headers: { 'content-type': 'application/json', 'x-csrf-token': csrfToken },
    body: JSON.stringify(body),
  });
  const data = (await response.json().catch(() => ({}))) as {
    message?: string;
    error?: string;
  };
  if (!response.ok) throw new Error(data.message ?? data.error ?? 'Request failed');
  return data as Record<string, unknown>;
}

export function isoDate(value: Date | string | null | undefined): string {
  if (!value) return '';
  return new Date(value).toISOString().slice(0, 10);
}

export function isoDateTime(value: Date | string | null | undefined): string {
  if (!value) return '';
  return new Date(value).toISOString().slice(0, 16);
}

export function labelName(row: { nameEn: string; nameAr?: string | null }, locale: Locale): string {
  return locale === 'ar' ? (row.nameAr ?? row.nameEn) : row.nameEn;
}

export function employeeLabel(
  employee: { employeeNumber: string; nameEn: string; nameAr?: string | null },
  locale: Locale,
): string {
  return `${employee.employeeNumber} — ${labelName(employee, locale)}`;
}

export function StatCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: string | number;
  hint?: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-2 text-2xl font-semibold text-slate-900">{value}</p>
      {hint ? <p className="mt-1 text-xs text-slate-500">{hint}</p> : null}
    </div>
  );
}

export function HrPanel({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
          {subtitle ? <p className="mt-1 text-sm text-slate-600">{subtitle}</p> : null}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

export function HrTable({
  headers,
  rows,
  empty,
}: {
  headers: string[];
  rows: Array<Array<ReactNode>>;
  empty: string;
}) {
  if (rows.length === 0) return <p className="text-sm text-slate-500">{empty}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full divide-y divide-slate-200 text-sm">
        <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
          <tr>
            {headers.map((header) => (
              <th key={header} className="whitespace-nowrap px-3 py-2 font-medium">
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((row, rowIndex) => (
            <tr key={rowIndex} className="align-top">
              {row.map((cell, cellIndex) => (
                <td key={cellIndex} className="whitespace-nowrap px-3 py-2 text-slate-700">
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

export function StatusPill({ value }: { value: string | null | undefined }) {
  if (!value) return <span className="text-slate-400">—</span>;
  const tone =
    value.includes('APPROVED') || value === 'ACTIVE' || value === 'COMPLETED'
      ? 'bg-emerald-50 text-emerald-700'
      : value.includes('REJECT') || value === 'CANCELLED' || value === 'TERMINATED'
        ? 'bg-rose-50 text-rose-700'
        : value.includes('PENDING') || value === 'SUBMITTED' || value === 'UNDER_REVIEW'
          ? 'bg-amber-50 text-amber-700'
          : 'bg-slate-100 text-slate-700';
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${tone}`}>{value}</span>;
}

export function HrActionForm({
  endpoint,
  method = 'POST',
  fields,
  submitLabel,
  csrfToken,
  successMessage,
  hidden,
  columns = 2,
  children,
  confirm,
}: {
  endpoint: string;
  method?: 'POST' | 'PATCH' | 'PUT';
  fields: HrField[];
  submitLabel: string;
  csrfToken: string;
  successMessage: string;
  hidden?: Record<string, unknown>;
  columns?: 1 | 2 | 3;
  children?: ReactNode;
  confirm?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (confirm && !window.confirm(confirm)) return;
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
      await sendHr(endpoint, method, csrfToken, body);
      setMessage(successMessage);
      form.reset();
      startTransition(() => router.refresh());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Request failed');
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4"
    >
      <div
        className={`grid gap-3 ${columns === 3 ? 'md:grid-cols-3' : columns === 2 ? 'md:grid-cols-2' : ''}`}
      >
        {fields.map((field) => (
          <label key={field.name} className="space-y-1 text-sm">
            <span className="font-medium text-slate-700">
              {field.label}
              {field.required ? <span className="text-rose-600"> *</span> : null}
            </span>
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
                min={field.min}
                max={field.max}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            )}
            {field.help ? <span className="block text-xs text-slate-500">{field.help}</span> : null}
          </label>
        ))}
      </div>
      {children}
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
        >
          {pending ? '…' : submitLabel}
        </button>
        {message ? <span className="text-sm text-emerald-700">{message}</span> : null}
        {error ? <span className="text-sm text-rose-700">{error}</span> : null}
      </div>
    </form>
  );
}

export function HrUploadForm({
  csrfToken,
  branchId,
  employeeId,
  categories,
  labels,
  onUploaded,
}: {
  csrfToken: string;
  branchId: string;
  employeeId: string;
  categories: Array<{ id: string; label: string; isConfidential: boolean }>;
  labels: Dictionary['admin']['hr'];
  onUploaded?: () => void;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setMessage(null);
    const form = event.currentTarget;
    const formData = new FormData(form);
    const file = formData.get('file');
    if (!(file instanceof File) || file.size === 0) {
      setError(labels.common.required);
      setPending(false);
      return;
    }
    try {
      const upload = new FormData();
      upload.set('branchId', branchId);
      upload.set('file', file);
      const uploadResponse = await fetch('/api/v1/attachments', {
        method: 'POST',
        headers: { 'x-csrf-token': csrfToken },
        body: upload,
      });
      const uploaded = (await uploadResponse.json().catch(() => ({}))) as {
        id?: string;
        message?: string;
      };
      if (!uploadResponse.ok || !uploaded.id) {
        throw new Error(uploaded.message ?? labels.messages.actionFailed);
      }
      await sendHr(`/api/v1/admin/hr/employees/${employeeId}/documents`, 'POST', csrfToken, {
        employeeId,
        attachmentId: uploaded.id,
        categoryId: formData.get('categoryId'),
        title: formData.get('title'),
        expiresAt: formData.get('expiresAt') || null,
        isConfidential: formData.get('isConfidential') === 'on',
      });
      setMessage(labels.messages.saved);
      form.reset();
      onUploaded?.();
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : labels.messages.actionFailed);
    } finally {
      setPending(false);
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4"
    >
      <div className="grid gap-3 md:grid-cols-2">
        <label className="space-y-1 text-sm">
          <span className="font-medium text-slate-700">{labels.documents.category}</span>
          <select
            name="categoryId"
            required
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">—</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.label}
                {category.isConfidential ? ` · ${labels.common.confidential}` : ''}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-medium text-slate-700">{labels.documents.titleField}</span>
          <input
            name="title"
            required
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-medium text-slate-700">{labels.documents.expiresAt}</span>
          <input
            type="date"
            name="expiresAt"
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-medium text-slate-700">{labels.common.file}</span>
          <input
            type="file"
            name="file"
            required
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            name="isConfidential"
            className="h-4 w-4 rounded border-slate-300"
          />
          {labels.common.confidential}
        </label>
      </div>
      <p className="text-xs text-slate-500">{labels.messages.uploadHint}</p>
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
        >
          {pending ? '…' : labels.documents.upload}
        </button>
        {message ? <span className="text-sm text-emerald-700">{message}</span> : null}
        {error ? <span className="text-sm text-rose-700">{error}</span> : null}
      </div>
    </form>
  );
}

export function HrTabs({
  items,
  active,
  onChange,
}: {
  items: Array<{ key: string; label: string }>;
  active: string;
  onChange: (key: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
      {items.map((item) => (
        <button
          key={item.key}
          type="button"
          onClick={() => onChange(item.key)}
          className={`rounded-lg px-3 py-1.5 text-sm ${
            active === item.key
              ? 'bg-slate-900 text-white'
              : 'border border-slate-200 bg-white text-slate-700 hover:border-slate-300'
          }`}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

export function useHrFetch<T>(url: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(Boolean(url));
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const reload = () => setVersion((value) => value + 1);

  useEffect(() => {
    if (!url) {
      setData(null);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    void fetch(url, { headers: { accept: 'application/json' } })
      .then(async (response) => {
        const payload = (await response.json().catch(() => ({}))) as T & { message?: string };
        if (!response.ok) throw new Error(payload.message ?? 'Request failed');
        if (!cancelled) setData(payload);
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setError(caught instanceof Error ? caught.message : 'Request failed');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [url, version]);

  return { data, loading, error, reload };
}
