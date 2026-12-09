'use client';

import { useState } from 'react';
import type { Labels, Options, Audience } from './communications-ui';
import {
  announcementCategories,
  priorities,
  emptyAudience,
  Field,
  ActionButton,
  label,
  dateValue,
  toIso,
} from './communications-ui';
import { AudienceEditor } from './communications-ui';

export function CommunicationsAnnouncements({
  data,
  options,
  labels,
  locale,
  branchId,
  busy,
  statusLabels,
  categoryLabels,
  priorityLabels,
  onCreate,
  onAction,
  canCreate,
}: {
  data: { items?: Array<Record<string, unknown>> } | null;
  options: Options;
  labels: Labels;
  locale: 'ar' | 'en';
  branchId: string;
  busy: boolean;
  statusLabels: Record<string, string>;
  categoryLabels: Record<string, string>;
  priorityLabels: Record<string, string>;
  onCreate: (body: unknown) => Promise<unknown>;
  onAction: (id: string, body: unknown) => Promise<unknown>;
  canCreate: boolean;
}) {
  const [showForm, setShowForm] = useState(false);
  const [audiences, setAudiences] = useState<Audience[]>([emptyAudience()]);
  const [form, setForm] = useState({
    titleEn: '',
    titleAr: '',
    contentEn: '',
    contentAr: '',
    category: 'GENERAL',
    priority: 'NORMAL',
    publishAt: '',
    expiresAt: '',
  });
  async function create() {
    const created = await onCreate({
      ...form,
      branchId,
      publishAt: toIso(form.publishAt),
      expiresAt: toIso(form.expiresAt),
      audiences: audiences.map((audience) => ({
        targetType: audience.targetType,
        targetId: audience.targetId || null,
      })),
    });
    if (created) {
      setShowForm(false);
      setForm({
        titleEn: '',
        titleAr: '',
        contentEn: '',
        contentAr: '',
        category: 'GENERAL',
        priority: 'NORMAL',
        publishAt: '',
        expiresAt: '',
      });
      setAudiences([emptyAudience()]);
    }
  }
  async function action(id: string, actionName: string) {
    let reason: string | null = null;
    if (['reject', 'cancel'].includes(actionName)) {
      reason = window.prompt(labels.common.reason);
      if (!reason) return;
    }
    if (actionName === 'publish' && !window.confirm(labels.announcements.publishNow)) return;
    await onAction(id, { action: actionName, reason });
  }
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-xl font-semibold text-ink">{labels.announcements.title}</h3>
          <p className="text-sm text-ink/55">{labels.announcements.subtitle}</p>
        </div>
        {canCreate ? (
          <button
            type="button"
            onClick={() => setShowForm((value) => !value)}
            className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white"
          >
            {labels.announcements.create}
          </button>
        ) : null}
      </div>
      {showForm ? (
        <div className="space-y-3 rounded-2xl border border-ink/10 bg-card p-5">
          <div className="grid gap-3 md:grid-cols-2">
            <Field label={labels.announcements.titleEn}>
              <input
                value={form.titleEn}
                onChange={(event) => setForm({ ...form, titleEn: event.target.value })}
                className="w-full rounded-xl border border-ink/15 px-3 py-2 text-sm"
              />
            </Field>
            <Field label={labels.announcements.titleAr}>
              <input
                dir="rtl"
                value={form.titleAr}
                onChange={(event) => setForm({ ...form, titleAr: event.target.value })}
                className="w-full rounded-xl border border-ink/15 px-3 py-2 text-sm"
              />
            </Field>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <Field label={labels.announcements.contentEn}>
              <textarea
                rows={4}
                value={form.contentEn}
                onChange={(event) => setForm({ ...form, contentEn: event.target.value })}
                className="w-full rounded-xl border border-ink/15 px-3 py-2 text-sm"
              />
            </Field>
            <Field label={labels.announcements.contentAr}>
              <textarea
                dir="rtl"
                rows={4}
                value={form.contentAr}
                onChange={(event) => setForm({ ...form, contentAr: event.target.value })}
                className="w-full rounded-xl border border-ink/15 px-3 py-2 text-sm"
              />
            </Field>
          </div>
          <div className="grid gap-3 md:grid-cols-4">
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
            <Field label={labels.common.priority}>
              <select
                value={form.priority}
                onChange={(event) => setForm({ ...form, priority: event.target.value })}
                className="w-full rounded-xl border border-ink/15 px-3 py-2 text-sm"
              >
                {priorities.map((priority) => (
                  <option key={priority} value={priority}>
                    {label(priorityLabels, priority)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={labels.announcements.publishAt}>
              <input
                type="datetime-local"
                value={form.publishAt}
                onChange={(event) => setForm({ ...form, publishAt: event.target.value })}
                className="w-full rounded-xl border border-ink/15 px-3 py-2 text-sm"
              />
            </Field>
            <Field label={labels.announcements.expiresAt}>
              <input
                type="datetime-local"
                value={form.expiresAt}
                onChange={(event) => setForm({ ...form, expiresAt: event.target.value })}
                className="w-full rounded-xl border border-ink/15 px-3 py-2 text-sm"
              />
            </Field>
          </div>
          <AudienceEditor
            audiences={audiences}
            setAudiences={setAudiences}
            options={options}
            labels={labels}
            locale={locale}
          />
          <p className="text-xs text-amber-700">{labels.announcements.publishedNotice}</p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={create}
              className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {labels.common.create}
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-xl border border-ink/15 px-4 py-2 text-sm font-semibold text-ink/70"
            >
              {labels.common.cancel}
            </button>
          </div>
        </div>
      ) : null}
      <div className="overflow-x-auto rounded-2xl border border-ink/10 bg-card">
        <table className="w-full text-sm">
          <thead className="bg-ink/5 text-left text-xs uppercase tracking-wide text-ink/45">
            <tr>
              <th className="p-3">{labels.common.reference}</th>
              <th className="p-3">{labels.common.title}</th>
              <th className="p-3">{labels.common.category}</th>
              <th className="p-3">{labels.common.status}</th>
              <th className="p-3">{labels.announcements.recipients}</th>
              <th className="p-3">{labels.common.actions}</th>
            </tr>
          </thead>
          <tbody>
            {(data?.items ?? []).map((item) => (
              <tr key={String(item.id)} className="border-t border-ink/5 align-top">
                <td className="p-3 font-mono text-xs">{String(item.reference ?? '')}</td>
                <td className="p-3">
                  <p className="font-medium text-ink">
                    {locale === 'ar' ? String(item.titleAr ?? '') : String(item.titleEn ?? '')}
                  </p>
                  <p className="mt-1 text-xs text-ink/45">
                    {dateValue(String(item.createdAt ?? ''))}
                  </p>
                </td>
                <td className="p-3">{label(categoryLabels, String(item.category ?? ''))}</td>
                <td className="p-3">
                  <span className="rounded-full bg-ink/5 px-2 py-1 text-xs">
                    {label(statusLabels, String(item.status ?? ''))}
                  </span>
                </td>
                <td className="p-3">
                  {String((item._count as Record<string, unknown> | undefined)?.recipients ?? '0')}
                </td>
                <td className="p-3">
                  <div className="flex flex-wrap gap-1.5">
                    {item.status === 'DRAFT' ? (
                      <ActionButton
                        disabled={busy}
                        onClick={() => action(String(item.id), 'submit')}
                        label={labels.common.submit}
                      />
                    ) : null}
                    {item.status === 'SUBMITTED' ? (
                      <>
                        <ActionButton
                          disabled={busy}
                          onClick={() => action(String(item.id), 'approve')}
                          label={labels.common.approve}
                        />
                        <ActionButton
                          disabled={busy}
                          onClick={() => action(String(item.id), 'reject')}
                          label={labels.common.reject}
                        />
                      </>
                    ) : null}
                    {['APPROVED', 'SCHEDULED'].includes(String(item.status)) ? (
                      <ActionButton
                        disabled={busy}
                        onClick={() => action(String(item.id), 'publish')}
                        label={labels.common.publish}
                      />
                    ) : null}
                    {['DRAFT', 'SUBMITTED', 'APPROVED', 'SCHEDULED', 'PUBLISHED'].includes(
                      String(item.status),
                    ) ? (
                      <ActionButton
                        disabled={busy}
                        onClick={() => action(String(item.id), 'cancel')}
                        label={labels.common.cancel}
                      />
                    ) : null}
                    {['EXPIRED', 'CANCELLED'].includes(String(item.status)) ? (
                      <ActionButton
                        disabled={busy}
                        onClick={() => action(String(item.id), 'archive')}
                        label={labels.common.archive}
                      />
                    ) : null}
                  </div>
                </td>
              </tr>
            ))}
            {(data?.items ?? []).length === 0 ? (
              <tr>
                <td className="p-6 text-sm text-ink/45" colSpan={6}>
                  {labels.common.noRecords}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </section>
  );
}
