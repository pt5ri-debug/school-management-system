'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

export type AcademicFormField = {
  name: string;
  label: string;
  type: 'text' | 'number' | 'date' | 'select' | 'multiselect' | 'checkbox' | 'textarea';
  required?: boolean;
  nullable?: boolean;
  min?: number;
  max?: number;
  options?: Array<{ value: string; label: string }>;
  hint?: string;
  initial?: unknown;
};

export type AcademicFormLabels = {
  save: string;
  saved: string;
  actionFailed: string;
  select: string;
  none: string;
};

function initialValue(
  value: unknown,
  type: AcademicFormField['type'],
): string | boolean | string[] {
  if (type === 'checkbox') return value === undefined ? true : value === true;
  if (type === 'multiselect') return Array.isArray(value) ? value.map(String) : [];
  if (value === null || value === undefined) return '';
  if (type === 'date') return String(value).slice(0, 10);
  return String(value);
}

export function AcademicForm({
  endpoint,
  method = 'POST',
  csrfToken,
  fields,
  initial,
  labels,
  submitLabel,
  onDoneHref,
}: {
  endpoint: string;
  method?: 'POST' | 'PATCH' | 'PUT';
  csrfToken: string | null;
  fields: AcademicFormField[];
  initial?: Record<string, unknown> | object;
  labels: AcademicFormLabels;
  submitLabel?: string;
  onDoneHref?: string;
}) {
  const router = useRouter();
  const initialRecord = initial as Record<string, unknown> | undefined;
  const [values, setValues] = useState<Record<string, string | boolean | string[]>>(() =>
    Object.fromEntries(
      fields.map((field) => [
        field.name,
        initialValue(initialRecord?.[field.name] ?? field.initial, field.type),
      ]),
    ),
  );
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setMessage(null);
    const payload: Record<string, unknown> = {};
    for (const field of fields) {
      const raw = values[field.name];
      if (field.type === 'checkbox') {
        payload[field.name] = raw === true;
      } else if (field.type === 'multiselect') {
        payload[field.name] = Array.isArray(raw) ? raw : [];
      } else if (raw === '' || raw === undefined) {
        if (field.nullable) payload[field.name] = null;
      } else if (field.type === 'number') {
        payload[field.name] = Number(raw);
      } else {
        payload[field.name] = raw;
      }
    }
    try {
      const response = await fetch(endpoint, {
        method,
        headers: { 'content-type': 'application/json', 'x-csrf-token': csrfToken ?? '' },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { message?: string } | null;
        throw new Error(body?.message ?? labels.actionFailed);
      }
      setMessage(labels.saved);
      if (onDoneHref) router.push(onDoneHref);
      router.refresh();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : labels.actionFailed);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      className="grid gap-4 rounded-2xl border border-ink/10 bg-card p-5 shadow-sm md:grid-cols-2"
    >
      {fields.map((field) => {
        const value = values[field.name];
        const id = `academic-${field.name}`;
        if (field.type === 'checkbox') {
          return (
            <label
              key={field.name}
              htmlFor={id}
              className="flex items-center gap-2 text-sm text-ink"
            >
              <input
                id={id}
                type="checkbox"
                checked={value === true}
                onChange={(event) =>
                  setValues((current) => ({ ...current, [field.name]: event.target.checked }))
                }
                className="h-4 w-4 rounded border-ink/20"
              />
              {field.label}
            </label>
          );
        }
        if (field.type === 'multiselect') {
          const selected = Array.isArray(value) ? value : [];
          return (
            <fieldset key={field.name} className="space-y-2 text-sm text-ink md:col-span-2">
              <legend className="font-medium">{field.label}</legend>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {field.options?.map((option) => (
                  <label key={option.value} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={selected.includes(option.value)}
                      onChange={(event) =>
                        setValues((current) => ({
                          ...current,
                          [field.name]: event.target.checked
                            ? [...selected, option.value]
                            : selected.filter((entry) => entry !== option.value),
                        }))
                      }
                      className="h-4 w-4 rounded border-ink/20"
                    />
                    {option.label}
                  </label>
                ))}
              </div>
              {field.hint ? <span className="block text-xs text-ink/55">{field.hint}</span> : null}
            </fieldset>
          );
        }
        if (field.type === 'select') {
          return (
            <label key={field.name} htmlFor={id} className="space-y-1 text-sm text-ink">
              <span className="block font-medium">{field.label}</span>
              <select
                id={id}
                required={field.required}
                value={String(value ?? '')}
                onChange={(event) =>
                  setValues((current) => ({ ...current, [field.name]: event.target.value }))
                }
                className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
              >
                <option value="">{field.nullable ? labels.none : labels.select}</option>
                {field.options?.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              {field.hint ? <span className="block text-xs text-ink/55">{field.hint}</span> : null}
            </label>
          );
        }
        if (field.type === 'textarea') {
          return (
            <label
              key={field.name}
              htmlFor={id}
              className="space-y-1 text-sm text-ink md:col-span-2"
            >
              <span className="block font-medium">{field.label}</span>
              <textarea
                id={id}
                required={field.required}
                value={String(value ?? '')}
                onChange={(event) =>
                  setValues((current) => ({ ...current, [field.name]: event.target.value }))
                }
                rows={3}
                className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
              />
            </label>
          );
        }
        return (
          <label key={field.name} htmlFor={id} className="space-y-1 text-sm text-ink">
            <span className="block font-medium">{field.label}</span>
            <input
              id={id}
              type={field.type}
              required={field.required}
              min={field.min}
              max={field.max}
              value={String(value ?? '')}
              onChange={(event) =>
                setValues((current) => ({ ...current, [field.name]: event.target.value }))
              }
              className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
            />
            {field.hint ? <span className="block text-xs text-ink/55">{field.hint}</span> : null}
          </label>
        );
      })}
      <div className="flex flex-wrap items-center gap-3 md:col-span-2">
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
        >
          {saving ? '…' : submitLabel}
        </button>
        {message ? <span className="text-sm text-green-700">{message}</span> : null}
        {error ? <span className="text-sm text-red-700">{error}</span> : null}
      </div>
    </form>
  );
}
