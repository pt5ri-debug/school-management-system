'use client';

import { useState } from 'react';
import type { Labels } from './communications-ui';
import { announcementCategories, Field, label } from './communications-ui';

export function CommunicationsTemplates({
  data,
  labels,
  locale,
  busy,
  categoryLabels,
  onCreate,
  onPreview,
}: {
  data: { templates?: Array<Record<string, unknown>> } | null;
  labels: Labels;
  locale: 'ar' | 'en';
  busy: boolean;
  categoryLabels: Record<string, string>;
  onCreate: (body: unknown) => Promise<unknown>;
  onPreview: (body: unknown) => Promise<unknown>;
}) {
  const [form, setForm] = useState({
    code: '',
    nameEn: '',
    nameAr: '',
    category: 'GENERAL',
    subjectEn: '',
    subjectAr: '',
    bodyEn: '',
    bodyAr: '',
    variables: '',
  });
  const [preview, setPreview] = useState<Record<string, unknown> | null>(null);
  const [previewError, setPreviewError] = useState('');
  async function create() {
    const created = await onCreate({
      ...form,
      variables: form.variables
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean),
    });
    if (created) setForm({ ...form, code: '', nameEn: '', nameAr: '' });
  }
  async function showPreview(template: Record<string, unknown>) {
    setPreviewError('');
    let variables: string[] = [];
    try {
      const parsed = JSON.parse(String(template.variables ?? '[]')) as unknown;
      variables = Array.isArray(parsed)
        ? parsed.filter((item): item is string => typeof item === 'string')
        : [];
    } catch {
      variables = [];
    }
    const result = await onPreview({
      templateId: template.id,
      values: Object.fromEntries(variables.map((variable) => [variable, `[${variable}]`])),
    });
    if (result) setPreview(result as Record<string, unknown>);
    else setPreviewError(labels.common.error);
  }
  const templates = data?.templates ?? [];
  return (
    <section className="space-y-4">
      <div>
        <h3 className="text-xl font-semibold text-ink">{labels.templates.title}</h3>
        <p className="text-sm text-ink/55">{labels.templates.subtitle}</p>
      </div>
      <div className="space-y-3 rounded-2xl border border-ink/10 bg-card p-5">
        <div className="grid gap-3 md:grid-cols-3">
          <Field label={labels.templates.code}>
            <input
              value={form.code}
              onChange={(event) => setForm({ ...form, code: event.target.value.toUpperCase() })}
              className="w-full rounded-xl border border-ink/15 px-3 py-2 text-sm"
            />
          </Field>
          <Field label={labels.templates.nameEn}>
            <input
              value={form.nameEn}
              onChange={(event) => setForm({ ...form, nameEn: event.target.value })}
              className="w-full rounded-xl border border-ink/15 px-3 py-2 text-sm"
            />
          </Field>
          <Field label={labels.templates.nameAr}>
            <input
              dir="rtl"
              value={form.nameAr}
              onChange={(event) => setForm({ ...form, nameAr: event.target.value })}
              className="w-full rounded-xl border border-ink/15 px-3 py-2 text-sm"
            />
          </Field>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <Field label={labels.templates.subjectEn}>
            <input
              value={form.subjectEn}
              onChange={(event) => setForm({ ...form, subjectEn: event.target.value })}
              className="w-full rounded-xl border border-ink/15 px-3 py-2 text-sm"
            />
          </Field>
          <Field label={labels.templates.subjectAr}>
            <input
              dir="rtl"
              value={form.subjectAr}
              onChange={(event) => setForm({ ...form, subjectAr: event.target.value })}
              className="w-full rounded-xl border border-ink/15 px-3 py-2 text-sm"
            />
          </Field>
          <Field label={labels.templates.bodyEn}>
            <textarea
              rows={4}
              value={form.bodyEn}
              onChange={(event) => setForm({ ...form, bodyEn: event.target.value })}
              className="w-full rounded-xl border border-ink/15 px-3 py-2 text-sm"
            />
          </Field>
          <Field label={labels.templates.bodyAr}>
            <textarea
              dir="rtl"
              rows={4}
              value={form.bodyAr}
              onChange={(event) => setForm({ ...form, bodyAr: event.target.value })}
              className="w-full rounded-xl border border-ink/15 px-3 py-2 text-sm"
            />
          </Field>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          <Field label={labels.common.category}>
            <select
              value={form.category}
              onChange={(event) => setForm({ ...form, category: event.target.value })}
              className="w-full rounded-xl border border-ink/15 px-3 py-2 text-sm"
            >
              {announcementCategories.map((category) => (
                <option key={category} value={category}>
                  {label(categoryLabels, category)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={labels.templates.variables}>
            <input
              value={form.variables}
              onChange={(event) => setForm({ ...form, variables: event.target.value })}
              placeholder="student_name, branch_name"
              className="w-full rounded-xl border border-ink/15 px-3 py-2 text-sm"
            />
          </Field>
          <div className="flex items-end">
            <button
              type="button"
              disabled={busy}
              onClick={create}
              className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {labels.common.create}
            </button>
          </div>
        </div>
        <p className="text-xs text-ink/45">{labels.templates.variablesHelp}</p>
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        {templates.map((template) => (
          <article
            key={String(template.id)}
            className="rounded-2xl border border-ink/10 bg-card p-5"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-mono text-xs text-ink/45">{String(template.code ?? '')}</p>
                <h4 className="font-semibold text-ink">
                  {locale === 'ar' ? String(template.nameAr ?? '') : String(template.nameEn ?? '')}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => showPreview(template)}
                className="text-xs font-semibold text-brand"
              >
                {labels.templates.preview}
              </button>
            </div>
            <p className="mt-2 text-sm text-ink/60">
              {locale === 'ar'
                ? String(template.subjectAr ?? '')
                : String(template.subjectEn ?? '')}
            </p>
          </article>
        ))}
        {templates.length === 0 ? (
          <p className="text-sm text-ink/45">{labels.common.noRecords}</p>
        ) : null}
      </div>
      {previewError ? <p className="text-sm text-rose-700">{previewError}</p> : null}
      {preview ? (
        <div className="rounded-2xl border border-brand/20 bg-brand/5 p-5 text-sm">
          <p className="font-semibold text-ink">{labels.templates.previewTitle}</p>
          <p className="mt-2">{String(preview.subjectEn ?? '')}</p>
          <p className="mt-1 whitespace-pre-wrap text-ink/70">{String(preview.bodyEn ?? '')}</p>
        </div>
      ) : null}
    </section>
  );
}
