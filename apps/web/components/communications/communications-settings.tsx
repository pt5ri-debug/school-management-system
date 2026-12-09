'use client';

import { useEffect, useState } from 'react';
import type { Labels } from './communications-ui';
import { announcementCategories, Field, label } from './communications-ui';

export function CommunicationsSettings({
  data,
  labels,
  busy,
  canManage,
  categoryLabels,
  onSave,
}: {
  data: Record<string, unknown> | null;
  labels: Labels;
  busy: boolean;
  canManage: boolean;
  categoryLabels: Record<string, string>;
  onSave: (body: unknown) => Promise<unknown>;
}) {
  const [form, setForm] = useState({
    requireAnnouncementApproval: true,
    allowParentRequests: true,
    maxAttachmentMb: 10,
    retentionDays: 365,
    defaultCategory: 'GENERAL',
    announcementPrefix: 'ANN',
    requestPrefix: 'COM',
  });
  useEffect(() => {
    setForm({
      requireAnnouncementApproval: Boolean(data?.requireAnnouncementApproval ?? true),
      allowParentRequests: Boolean(data?.allowParentRequests ?? true),
      maxAttachmentMb: Number(data?.maxAttachmentMb ?? 10),
      retentionDays: Number(data?.retentionDays ?? 365),
      defaultCategory: String(data?.defaultCategory ?? 'GENERAL'),
      announcementPrefix: String(data?.announcementPrefix ?? 'ANN'),
      requestPrefix: String(data?.requestPrefix ?? 'COM'),
    });
  }, [data]);
  return (
    <section className="space-y-4">
      <div>
        <h3 className="text-xl font-semibold text-ink">{labels.settings.title}</h3>
        <p className="text-sm text-ink/55">{labels.settings.subtitle}</p>
      </div>
      <div className="space-y-3 rounded-2xl border border-ink/10 bg-card p-5">
        <label className="flex items-center gap-3 text-sm">
          <input
            type="checkbox"
            checked={form.requireAnnouncementApproval}
            onChange={(event) =>
              setForm({ ...form, requireAnnouncementApproval: event.target.checked })
            }
            disabled={!canManage}
          />
          {labels.settings.requireApproval}
        </label>
        <label className="flex items-center gap-3 text-sm">
          <input
            type="checkbox"
            checked={form.allowParentRequests}
            onChange={(event) => setForm({ ...form, allowParentRequests: event.target.checked })}
            disabled={!canManage}
          />
          {labels.settings.allowParentRequests}
        </label>
        <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
          {labels.settings.externalDisabled}
        </p>
        <div className="grid gap-3 md:grid-cols-3">
          <Field label={labels.settings.maxAttachmentMb}>
            <input
              type="number"
              min={1}
              max={100}
              value={form.maxAttachmentMb}
              onChange={(event) =>
                setForm({ ...form, maxAttachmentMb: Number(event.target.value) })
              }
              disabled={!canManage}
              className="w-full rounded-xl border border-ink/15 px-3 py-2 text-sm"
            />
          </Field>
          <Field label={labels.settings.retentionDays}>
            <input
              type="number"
              min={30}
              max={3650}
              value={form.retentionDays}
              onChange={(event) => setForm({ ...form, retentionDays: Number(event.target.value) })}
              disabled={!canManage}
              className="w-full rounded-xl border border-ink/15 px-3 py-2 text-sm"
            />
          </Field>
          <Field label={labels.settings.defaultCategory}>
            <select
              value={form.defaultCategory}
              onChange={(event) => setForm({ ...form, defaultCategory: event.target.value })}
              disabled={!canManage}
              className="w-full rounded-xl border border-ink/15 px-3 py-2 text-sm"
            >
              {announcementCategories.map((category) => (
                <option key={category} value={category}>
                  {label(categoryLabels, category)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={labels.settings.announcementPrefix}>
            <input
              value={form.announcementPrefix}
              onChange={(event) => setForm({ ...form, announcementPrefix: event.target.value })}
              disabled={!canManage}
              className="w-full rounded-xl border border-ink/15 px-3 py-2 text-sm"
            />
          </Field>
          <Field label={labels.settings.requestPrefix}>
            <input
              value={form.requestPrefix}
              onChange={(event) => setForm({ ...form, requestPrefix: event.target.value })}
              disabled={!canManage}
              className="w-full rounded-xl border border-ink/15 px-3 py-2 text-sm"
            />
          </Field>
        </div>
        {canManage ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => onSave(form)}
            className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {labels.common.save}
          </button>
        ) : null}
      </div>
    </section>
  );
}

export function CommunicationsAudit({
  data,
  labels,
  locale,
}: {
  data: { events?: Array<Record<string, unknown>> } | null;
  labels: Labels;
  locale: 'ar' | 'en';
}) {
  return (
    <section className="space-y-4">
      <div>
        <h3 className="text-xl font-semibold text-ink">{labels.tabs.audit}</h3>
      </div>
      <div className="space-y-2">
        {(data?.events ?? []).map((event) => (
          <div
            key={String(event.id)}
            className="rounded-2xl border border-ink/10 bg-card p-4 text-sm"
          >
            <div className="flex flex-wrap justify-between gap-2">
              <p className="font-mono text-xs text-ink/45">{String(event.action ?? '')}</p>
              <p className="text-xs text-ink/45">
                {new Date(String(event.createdAt ?? '')).toLocaleString(locale)}
              </p>
            </div>
            <p className="mt-1 text-ink/65">
              {String(event.entityType ?? '')} · {String(event.entityId ?? '')}
            </p>
          </div>
        ))}
        {(data?.events ?? []).length === 0 ? (
          <p className="text-sm text-ink/45">{labels.common.noRecords}</p>
        ) : null}
      </div>
    </section>
  );
}
