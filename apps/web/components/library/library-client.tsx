'use client';

import { useRouter } from 'next/navigation';
import { useTransition, type FormEvent, type ReactNode } from 'react';
import { useState } from 'react';

export type LibraryField = {
  name: string;
  label: string;
  type?:
    'text' | 'number' | 'date' | 'datetime-local' | 'email' | 'textarea' | 'select' | 'checkbox';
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
  method: 'POST' | 'PATCH',
  csrfToken: string,
  body: Record<string, unknown>,
) {
  const response = await fetch(endpoint, {
    method,
    headers: { 'content-type': 'application/json', 'x-csrf-token': csrfToken },
    body: JSON.stringify(body),
  });
  const data = (await response.json().catch(() => ({}))) as { message?: string; error?: string };
  if (!response.ok) {
    throw new Error(data.message ?? data.error ?? 'Request failed');
  }
  return data;
}

export function LibraryActionForm({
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
  method?: 'POST' | 'PATCH';
  fields: LibraryField[];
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
      const raw = formData.get(field.name);
      if (field.type === 'checkbox') {
        body[field.name] = formData.get(field.name) === 'on';
        continue;
      }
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

export function LibraryActionButton({
  endpoint,
  label,
  csrfToken,
  body,
  confirmText,
  tone = 'slate',
  successMessage,
}: {
  endpoint: string;
  label: string;
  csrfToken: string;
  body?: Record<string, unknown>;
  confirmText?: string;
  tone?: 'slate' | 'green' | 'red' | 'amber';
  successMessage?: string;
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
      await send(endpoint, 'POST', csrfToken, body ?? {});
      if (successMessage) window.alert(successMessage);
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
        className={`rounded-md px-3 py-1.5 text-xs font-semibold disabled:opacity-50 ${tones[tone]}`}
      >
        {pending ? '…' : label}
      </button>
      {error ? <span className="max-w-48 text-xs text-rose-700">{error}</span> : null}
    </span>
  );
}
