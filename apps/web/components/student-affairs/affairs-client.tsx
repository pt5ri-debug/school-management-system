'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { adminApi } from '@/components/admin/api';

export interface AffairsField {
  name: string;
  label: string;
  type?: 'text' | 'textarea' | 'select' | 'date' | 'number' | 'checkbox' | 'hidden';
  required?: boolean;
  defaultValue?: string;
  options?: Array<{ value: string; label: string }>;
  placeholder?: string;
}

function fieldValue(field: AffairsField, form: FormData): unknown {
  if (field.type === 'checkbox') return form.get(field.name) === 'on';
  const raw = String(form.get(field.name) ?? '').trim();
  if (!raw) return undefined;
  if (field.type === 'number') return Number(raw);
  return raw;
}

export function AffairsForm({
  endpoint,
  method = 'POST',
  fields,
  submitLabel,
  csrfToken,
  successMessage,
  compact = false,
}: {
  endpoint: string;
  method?: string;
  fields: AffairsField[];
  submitLabel: string;
  csrfToken: string | null;
  successMessage: string;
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
      setError(cause instanceof Error ? cause.message : 'The action failed.');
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

export function AffairsDownloadButton({
  endpoint,
  label,
  csrfToken,
  method = 'POST',
}: {
  endpoint: string;
  label: string;
  csrfToken: string | null;
  method?: 'GET' | 'POST';
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onClick() {
    if (method === 'POST' && !csrfToken) {
      setError('Your session is missing a CSRF token. Sign in again.');
      return;
    }
    setPending(true);
    setError(null);
    try {
      const response = await fetch(endpoint, {
        method,
        credentials: 'same-origin',
        headers: method === 'POST' && csrfToken ? { 'x-csrf-token': csrfToken } : {},
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as { message?: unknown };
        throw new Error(
          typeof data.message === 'string' ? data.message : 'The document could not be loaded.',
        );
      }
      const blob = await response.blob();
      const disposition = response.headers.get('content-disposition') ?? '';
      const filename = /filename="([^"]+)"/.exec(disposition)?.[1] ?? 'document.pdf';
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The document could not be loaded.');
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

export function AffairsActionButton({
  endpoint,
  label,
  csrfToken,
  body,
  confirmation,
  variant = 'secondary',
  successMessage,
}: {
  endpoint: string;
  label: string;
  csrfToken: string | null;
  body?: Record<string, unknown>;
  confirmation?: string;
  variant?: 'primary' | 'secondary' | 'danger';
  successMessage?: string;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function onClick() {
    if (confirmation && !window.confirm(confirmation)) return;
    setPending(true);
    setError(null);
    setSuccess(null);
    try {
      await adminApi(endpoint, 'POST', csrfToken, body ?? {});
      setSuccess(successMessage ?? 'Done.');
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The action failed.');
    } finally {
      setPending(false);
    }
  }

  const classes =
    variant === 'primary'
      ? 'bg-brand text-white'
      : variant === 'danger'
        ? 'bg-red-700 text-white'
        : 'border border-ink/15 bg-white text-ink/75';
  return (
    <span className="inline-flex flex-col gap-1">
      <button
        type="button"
        onClick={onClick}
        disabled={pending}
        className={`rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-60 ${classes}`}
      >
        {pending ? '…' : label}
      </button>
      {error ? <span className="text-xs text-red-700">{error}</span> : null}
      {success ? <span className="text-xs text-emerald-700">{success}</span> : null}
    </span>
  );
}
