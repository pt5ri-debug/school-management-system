'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { adminApi } from '@/components/admin/api';

export interface AttendanceField {
  name: string;
  label: string;
  type?: 'text' | 'textarea' | 'select' | 'date' | 'time' | 'number' | 'checkbox' | 'hidden';
  required?: boolean;
  defaultValue?: string;
  options?: Array<{ value: string; label: string }>;
  placeholder?: string;
}

function fieldValue(field: AttendanceField, form: FormData): unknown {
  if (field.type === 'checkbox') return form.get(field.name) === 'on';
  const raw = String(form.get(field.name) ?? '').trim();
  if (!raw) return undefined;
  if (field.type === 'number') return Number(raw);
  return raw;
}

export function AttendanceForm({
  endpoint,
  method = 'POST',
  fields,
  submitLabel,
  csrfToken,
  successMessage,
  errorMessage,
  compact = false,
}: {
  endpoint: string;
  method?: string;
  fields: AttendanceField[];
  submitLabel: string;
  csrfToken: string | null;
  successMessage: string;
  errorMessage: string;
  compact?: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const body: Record<string, unknown> = {};
    for (const field of fields) {
      const value = fieldValue(field, form);
      if (value !== undefined) body[field.name] = value;
    }
    setPending(true);
    setError(null);
    setSuccess(null);
    try {
      await adminApi(endpoint, method, csrfToken, body);
      setSuccess(successMessage);
      formElement.reset();
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : errorMessage);
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className={compact ? 'space-y-3' : 'space-y-4'}>
      <div className={compact ? 'grid gap-3 sm:grid-cols-2' : 'grid gap-4 sm:grid-cols-2'}>
        {fields.map((field) => (
          <label key={field.name} className="space-y-1 text-sm">
            <span className="block font-medium text-ink">{field.label}</span>
            {field.type === 'hidden' ? (
              <input type="hidden" name={field.name} defaultValue={field.defaultValue} />
            ) : field.type === 'textarea' ? (
              <textarea
                name={field.name}
                required={field.required}
                defaultValue={field.defaultValue}
                placeholder={field.placeholder}
                rows={3}
                className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
              />
            ) : field.type === 'select' ? (
              <select
                name={field.name}
                required={field.required}
                defaultValue={field.defaultValue ?? ''}
                className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
              >
                <option value="">—</option>
                {(field.options ?? []).map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            ) : field.type === 'checkbox' ? (
              <input
                type="checkbox"
                name={field.name}
                defaultChecked={field.defaultValue === 'true'}
                className="mt-2 h-4 w-4 rounded border-ink/20"
              />
            ) : (
              <input
                type={field.type ?? 'text'}
                name={field.name}
                required={field.required}
                defaultValue={field.defaultValue}
                placeholder={field.placeholder}
                className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
              />
            )}
          </label>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
        >
          {pending ? '…' : submitLabel}
        </button>
        {error ? <p className="text-sm text-red-700">{error}</p> : null}
        {success ? <p className="text-sm text-emerald-700">{success}</p> : null}
      </div>
    </form>
  );
}

export function AttendanceActionButton({
  endpoint,
  label,
  csrfToken,
  body,
  confirmation,
  successMessage,
  variant = 'secondary',
}: {
  endpoint: string;
  label: string;
  csrfToken: string | null;
  body?: Record<string, unknown>;
  confirmation?: string;
  successMessage: string;
  variant?: 'primary' | 'secondary' | 'danger';
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const className =
    variant === 'primary'
      ? 'rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-60'
      : variant === 'danger'
        ? 'rounded-lg bg-red-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60'
        : 'rounded-lg border border-ink/15 px-4 py-2 text-sm font-semibold text-ink/75 disabled:opacity-60';

  async function onClick() {
    if (confirmation && !window.confirm(confirmation)) return;
    setPending(true);
    setError(null);
    setSuccess(null);
    try {
      await adminApi(endpoint, 'POST', csrfToken, body ?? {});
      setSuccess(successMessage);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The action failed.');
    } finally {
      setPending(false);
    }
  }

  return (
    <span className="inline-flex flex-col gap-1">
      <button type="button" onClick={onClick} disabled={pending} className={className}>
        {pending ? '…' : label}
      </button>
      {error ? <span className="text-xs text-red-700">{error}</span> : null}
      {success ? <span className="text-xs text-emerald-700">{success}</span> : null}
    </span>
  );
}

export function AttendanceRecordEditor({
  registerId,
  record,
  csrfToken,
  labels,
  disabled,
  reopened,
}: {
  registerId: string;
  record: {
    id: string;
    status: string;
    arrivalTime: string | null;
    earlyDepartureTime: string | null;
    remarks: string | null;
    version: number;
  };
  csrfToken: string | null;
  labels: {
    status: string;
    arrivalTime: string;
    earlyDepartureTime: string;
    remarks: string;
    reason: string;
    save: string;
    statuses: Record<string, string>;
  };
  disabled: boolean;
  reopened: boolean;
}) {
  const router = useRouter();
  const [status, setStatus] = useState(record.status === 'NOT_RECORDED' ? '' : record.status);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body: Record<string, unknown> = {
      status,
      version: record.version,
    };
    const arrivalTime = String(form.get('arrivalTime') ?? '').trim();
    const earlyDepartureTime = String(form.get('earlyDepartureTime') ?? '').trim();
    const remarks = String(form.get('remarks') ?? '').trim();
    const reason = String(form.get('reason') ?? '').trim();
    if (arrivalTime) body.arrivalTime = arrivalTime;
    if (earlyDepartureTime) body.earlyDepartureTime = earlyDepartureTime;
    if (remarks) body.remarks = remarks;
    if (reason) body.reason = reason;
    setPending(true);
    setError(null);
    try {
      await adminApi(
        `/api/v1/admin/attendance/registers/${registerId}/records/${record.id}`,
        'PATCH',
        csrfToken,
        body,
      );
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The record could not be saved.');
    } finally {
      setPending(false);
    }
  }

  if (disabled) {
    return (
      <span className="rounded-full bg-ink/5 px-2.5 py-1 text-xs font-semibold text-ink/70">
        {labels.statuses[record.status] ?? record.status}
      </span>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          className="rounded-lg border border-ink/15 bg-white px-2 py-1.5 text-xs"
          aria-label={labels.status}
        >
          <option value="">—</option>
          {['PRESENT', 'ABSENT', 'LATE', 'EXCUSED', 'EARLY_LEAVE'].map((value) => (
            <option key={value} value={value}>
              {labels.statuses[value] ?? value}
            </option>
          ))}
        </select>
        {status === 'LATE' ? (
          <input
            type="time"
            name="arrivalTime"
            defaultValue={record.arrivalTime ?? ''}
            required
            className="rounded-lg border border-ink/15 bg-white px-2 py-1.5 text-xs"
            aria-label={labels.arrivalTime}
          />
        ) : null}
        {status === 'EARLY_LEAVE' ? (
          <input
            type="time"
            name="earlyDepartureTime"
            defaultValue={record.earlyDepartureTime ?? ''}
            required
            className="rounded-lg border border-ink/15 bg-white px-2 py-1.5 text-xs"
            aria-label={labels.earlyDepartureTime}
          />
        ) : null}
        <input
          name="remarks"
          defaultValue={record.remarks ?? ''}
          placeholder={labels.remarks}
          className="min-w-40 rounded-lg border border-ink/15 bg-white px-2 py-1.5 text-xs"
        />
        {reopened ? (
          <input
            name="reason"
            required
            placeholder={labels.reason}
            className="min-w-40 rounded-lg border border-ink/15 bg-white px-2 py-1.5 text-xs"
          />
        ) : null}
        <button
          type="submit"
          disabled={pending || !status}
          className="rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
        >
          {pending ? '…' : labels.save}
        </button>
      </div>
      {error ? <p className="text-xs text-red-700">{error}</p> : null}
    </form>
  );
}

export function AttendanceDownloadButton({ endpoint, label }: { endpoint: string; label: string }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onClick() {
    setPending(true);
    setError(null);
    try {
      const response = await fetch(endpoint, { credentials: 'same-origin' });
      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as { message?: unknown };
        throw new Error(typeof data.message === 'string' ? data.message : 'Export failed.');
      }
      const blob = await response.blob();
      const disposition = response.headers.get('content-disposition') ?? '';
      const filename = /filename="([^"]+)"/.exec(disposition)?.[1] ?? 'attendance.csv';
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Export failed.');
    } finally {
      setPending(false);
    }
  }

  return (
    <span className="inline-flex flex-col gap-1">
      <button
        type="button"
        onClick={onClick}
        disabled={pending}
        className="rounded-lg border border-ink/15 px-3 py-1.5 text-xs font-semibold text-ink/75 disabled:opacity-60"
      >
        {pending ? '…' : label}
      </button>
      {error ? <span className="text-xs text-red-700">{error}</span> : null}
    </span>
  );
}

export function AttendanceNotificationReadButton({
  notificationId,
  label,
  csrfToken,
}: {
  notificationId: string;
  label: string;
  csrfToken: string | null;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  async function onClick() {
    setPending(true);
    try {
      await adminApi(
        `/api/v1/attendance/notifications/${notificationId}/read`,
        'POST',
        csrfToken,
        {},
      );
      router.refresh();
    } finally {
      setPending(false);
    }
  }
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={pending}
      className="rounded-lg border border-ink/15 px-2 py-1 text-xs font-semibold text-ink/70 disabled:opacity-60"
    >
      {pending ? '…' : label}
    </button>
  );
}
