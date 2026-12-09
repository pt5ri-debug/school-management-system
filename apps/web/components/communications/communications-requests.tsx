'use client';

import { useState } from 'react';
import type { Labels, Options } from './communications-ui';
import { Field, ActionButton, label, priorities } from './communications-ui';

export function CommunicationsRequests({
  data,
  labels,
  branchId,
  busy,
  statusLabels,
  priorityLabels,
  categoryLabels,
  onCreate,
  onAction,
  currentUserId,
}: {
  data: { items?: Array<Record<string, unknown>> } | null;
  options: Options;
  labels: Labels;
  locale: 'ar' | 'en';
  branchId: string;
  currentUserId: string;
  busy: boolean;
  statusLabels: Record<string, string>;
  priorityLabels: Record<string, string>;
  categoryLabels: Record<string, string>;
  onCreate: (body: unknown) => Promise<unknown>;
  onAction: (id: string, body: unknown) => Promise<unknown>;
}) {
  const [form, setForm] = useState({
    subject: '',
    description: '',
    category: 'GENERAL',
    priority: 'NORMAL',
  });
  async function create() {
    const created = await onCreate({ ...form, branchId });
    if (created) setForm({ ...form, subject: '', description: '' });
  }
  async function action(id: string, actionName: string) {
    const body: Record<string, unknown> = { action: actionName };
    if (actionName === 'assign') body.assignedUserId = currentUserId;
    if (actionName === 'respond') {
      const message = window.prompt(labels.requests.response);
      if (!message) return;
      body.message = message;
    }
    if (actionName === 'resolve') {
      const notes = window.prompt(labels.requests.resolutionNotes);
      if (!notes) return;
      body.resolutionNotes = notes;
      body.message = notes;
    }
    if (actionName === 'cancel') {
      const reason = window.prompt(labels.common.reason);
      if (!reason) return;
      body.reason = reason;
    }
    await onAction(id, body);
  }
  const items = data?.items ?? [];
  return (
    <section className="space-y-4">
      <div>
        <h3 className="text-xl font-semibold text-ink">{labels.requests.title}</h3>
        <p className="text-sm text-ink/55">{labels.requests.subtitle}</p>
      </div>
      <div className="space-y-3 rounded-2xl border border-ink/10 bg-card p-5">
        <div className="grid gap-3 md:grid-cols-4">
          <Field label={labels.requests.subject}>
            <input
              value={form.subject}
              onChange={(event) => setForm({ ...form, subject: event.target.value })}
              className="w-full rounded-xl border border-ink/15 px-3 py-2 text-sm"
            />
          </Field>
          <Field label={labels.common.category}>
            <select
              value={form.category}
              onChange={(event) => setForm({ ...form, category: event.target.value })}
              className="w-full rounded-xl border border-ink/15 px-3 py-2 text-sm"
            >
              {[
                'GENERAL',
                'PARENT_INQUIRY',
                'CLARIFICATION',
                'APPOINTMENT',
                'ADMINISTRATIVE',
                'TECHNICAL_SUPPORT',
                'DOCUMENT',
              ].map((category) => (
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
          <div className="flex items-end">
            <button
              type="button"
              disabled={busy}
              onClick={create}
              className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {labels.requests.create}
            </button>
          </div>
        </div>
        <Field label={labels.requests.description}>
          <textarea
            rows={3}
            value={form.description}
            onChange={(event) => setForm({ ...form, description: event.target.value })}
            className="w-full rounded-xl border border-ink/15 px-3 py-2 text-sm"
          />
        </Field>
      </div>
      <div className="space-y-3">
        {items.map((request) => (
          <article
            key={String(request.id)}
            className="rounded-2xl border border-ink/10 bg-card p-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-mono text-xs text-ink/45">
                  {String(request.requestNumber ?? '')}
                </p>
                <h4 className="font-semibold text-ink">{String(request.subject ?? '')}</h4>
                <p className="mt-1 text-sm text-ink/60">{String(request.description ?? '')}</p>
                <p className="mt-1 text-xs text-ink/45">
                  {label(categoryLabels, String(request.category ?? ''))} ·{' '}
                  {label(statusLabels, String(request.status ?? ''))} ·{' '}
                  {label(priorityLabels, String(request.priority ?? ''))}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {request.status === 'SUBMITTED' ? (
                  <ActionButton
                    disabled={busy}
                    onClick={() => action(String(request.id), 'assign')}
                    label={labels.requests.assignUser}
                  />
                ) : null}
                {['SUBMITTED', 'ASSIGNED'].includes(String(request.status)) ? (
                  <ActionButton
                    disabled={busy}
                    onClick={() => action(String(request.id), 'start')}
                    label={labels.requests.start}
                  />
                ) : null}
                {['ASSIGNED', 'IN_PROGRESS', 'WAITING_FOR_REQUESTER'].includes(
                  String(request.status),
                ) ? (
                  <>
                    <ActionButton
                      disabled={busy}
                      onClick={() => action(String(request.id), 'respond')}
                      label={labels.requests.response}
                    />
                    <ActionButton
                      disabled={busy}
                      onClick={() => action(String(request.id), 'resolve')}
                      label={labels.requests.resolve}
                    />
                  </>
                ) : null}
                {request.status === 'RESPONDED' ? (
                  <ActionButton
                    disabled={busy}
                    onClick={() => action(String(request.id), 'close')}
                    label={labels.requests.close}
                  />
                ) : null}
                {!['CLOSED', 'CANCELLED'].includes(String(request.status)) ? (
                  <ActionButton
                    disabled={busy}
                    onClick={() => action(String(request.id), 'cancel')}
                    label={labels.requests.cancelRequest}
                  />
                ) : null}
              </div>
            </div>
          </article>
        ))}
        {items.length === 0 ? (
          <p className="text-sm text-ink/45">{labels.common.noRecords}</p>
        ) : null}
      </div>
    </section>
  );
}
