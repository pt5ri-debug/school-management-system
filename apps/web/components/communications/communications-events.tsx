'use client';

import { useState } from 'react';
import type { Labels, Options, Audience } from './communications-ui';
import { Field, ActionButton, label, dateValue, toIso, emptyAudience } from './communications-ui';
import { AudienceEditor } from './communications-ui';

export function CommunicationsEvents({
  data,
  options,
  labels,
  locale,
  branchId,
  busy,
  statusLabels,
  categoryLabels,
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
  onCreate: (body: unknown) => Promise<unknown>;
  onAction: (id: string, body: unknown) => Promise<unknown>;
  canCreate: boolean;
}) {
  const [showForm, setShowForm] = useState(false);
  const [audiences, setAudiences] = useState<Audience[]>([emptyAudience()]);
  const [form, setForm] = useState({
    titleEn: '',
    titleAr: '',
    descriptionEn: '',
    descriptionAr: '',
    category: 'EVENT',
    location: '',
    startsAt: '',
    endsAt: '',
    reminderAt: '',
  });
  async function create() {
    const created = await onCreate({
      ...form,
      branchId,
      startsAt: form.startsAt,
      endsAt: form.endsAt,
      reminderAt: toIso(form.reminderAt),
      audiences: audiences.map((audience) => ({
        targetType: audience.targetType,
        targetId: audience.targetId || null,
      })),
    });
    if (created) {
      setShowForm(false);
      setForm({ ...form, titleEn: '', titleAr: '', startsAt: '', endsAt: '' });
      setAudiences([emptyAudience()]);
    }
  }
  async function action(id: string, actionName: string) {
    let reason: string | null = null;
    if (actionName === 'cancel') {
      reason = window.prompt(labels.common.reason);
      if (!reason) return;
    }
    await onAction(id, { action: actionName, reason });
  }
  const items = data?.items ?? [];
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-xl font-semibold text-ink">{labels.events.title}</h3>
          <p className="text-sm text-ink/55">{labels.events.subtitle}</p>
        </div>
        {canCreate ? (
          <button
            type="button"
            onClick={() => setShowForm((value) => !value)}
            className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white"
          >
            {labels.events.create}
          </button>
        ) : null}
      </div>
      {showForm ? (
        <div className="space-y-3 rounded-2xl border border-ink/10 bg-card p-5">
          <div className="grid gap-3 md:grid-cols-2">
            <Field label={labels.events.titleEn}>
              <input
                value={form.titleEn}
                onChange={(event) => setForm({ ...form, titleEn: event.target.value })}
                className="w-full rounded-xl border border-ink/15 px-3 py-2 text-sm"
              />
            </Field>
            <Field label={labels.events.titleAr}>
              <input
                dir="rtl"
                value={form.titleAr}
                onChange={(event) => setForm({ ...form, titleAr: event.target.value })}
                className="w-full rounded-xl border border-ink/15 px-3 py-2 text-sm"
              />
            </Field>
            <Field label={labels.events.descriptionEn}>
              <textarea
                rows={3}
                value={form.descriptionEn}
                onChange={(event) => setForm({ ...form, descriptionEn: event.target.value })}
                className="w-full rounded-xl border border-ink/15 px-3 py-2 text-sm"
              />
            </Field>
            <Field label={labels.events.descriptionAr}>
              <textarea
                dir="rtl"
                rows={3}
                value={form.descriptionAr}
                onChange={(event) => setForm({ ...form, descriptionAr: event.target.value })}
                className="w-full rounded-xl border border-ink/15 px-3 py-2 text-sm"
              />
            </Field>
            <Field label={labels.events.startsAt}>
              <input
                type="datetime-local"
                value={form.startsAt}
                onChange={(event) => setForm({ ...form, startsAt: event.target.value })}
                className="w-full rounded-xl border border-ink/15 px-3 py-2 text-sm"
              />
            </Field>
            <Field label={labels.events.endsAt}>
              <input
                type="datetime-local"
                value={form.endsAt}
                onChange={(event) => setForm({ ...form, endsAt: event.target.value })}
                className="w-full rounded-xl border border-ink/15 px-3 py-2 text-sm"
              />
            </Field>
            <Field label={labels.events.reminderAt}>
              <input
                type="datetime-local"
                value={form.reminderAt}
                onChange={(event) => setForm({ ...form, reminderAt: event.target.value })}
                className="w-full rounded-xl border border-ink/15 px-3 py-2 text-sm"
              />
            </Field>
            <Field label={labels.events.location}>
              <input
                value={form.location}
                onChange={(event) => setForm({ ...form, location: event.target.value })}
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
      <div className="space-y-3">
        {items.map((event) => {
          const calendar = event.calendarEvent as Record<string, unknown> | undefined;
          return (
            <article
              key={String(event.id)}
              className="rounded-2xl border border-ink/10 bg-card p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h4 className="font-semibold text-ink">
                    {locale === 'ar'
                      ? String(calendar?.titleAr ?? '')
                      : String(calendar?.titleEn ?? '')}
                  </h4>
                  <p className="mt-1 text-sm text-ink/60">
                    {dateValue(String(calendar?.startsOn ?? ''))} —{' '}
                    {dateValue(String(calendar?.endsOn ?? ''))}
                  </p>
                  <p className="mt-1 text-xs text-ink/45">
                    {label(categoryLabels, String(event.category ?? ''))} ·{' '}
                    {String(event.location ?? '')}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <span className="rounded-full bg-ink/5 px-2 py-1 text-xs">
                    {label(statusLabels, String(event.publicationStatus ?? ''))}
                  </span>
                  {event.publicationStatus === 'DRAFT' ? (
                    <ActionButton
                      disabled={busy}
                      onClick={() => action(String(event.id), 'publish')}
                      label={labels.common.publish}
                    />
                  ) : null}
                  {['DRAFT', 'PUBLISHED'].includes(String(event.publicationStatus)) ? (
                    <ActionButton
                      disabled={busy}
                      onClick={() => action(String(event.id), 'cancel')}
                      label={labels.common.cancel}
                    />
                  ) : null}
                  {event.publicationStatus === 'PUBLISHED' ? (
                    <ActionButton
                      disabled={busy}
                      onClick={() => action(String(event.id), 'complete')}
                      label={labels.events.complete}
                    />
                  ) : null}
                </div>
              </div>
            </article>
          );
        })}
        {items.length === 0 ? (
          <p className="text-sm text-ink/45">{labels.common.noRecords}</p>
        ) : null}
      </div>
    </section>
  );
}
