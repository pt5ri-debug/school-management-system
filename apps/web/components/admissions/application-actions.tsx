'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { Dictionary } from '@sms/i18n';
import { adminApi } from '@/components/admin/api';

type Labels = Dictionary['admin']['admissions'];

export function ApplicationActions({
  applicationId,
  status,
  csrfToken,
  sections,
  labels,
  canSubmit,
  canReview,
  canApprove,
  canReject,
  canWithdraw,
  canNote,
}: {
  applicationId: string;
  status: string;
  csrfToken: string | null;
  sections: Array<{ id: string; label: string }>;
  labels: Labels;
  canSubmit: boolean;
  canReview: boolean;
  canApprove: boolean;
  canReject: boolean;
  canWithdraw: boolean;
  canNote: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sectionId, setSectionId] = useState('');
  const [existingStudentId, setExistingStudentId] = useState('');
  const [existingGuardianId, setExistingGuardianId] = useState('');
  const [duplicateAcknowledged, setDuplicateAcknowledged] = useState(false);
  const [approveNotes, setApproveNotes] = useState('');
  const [reason, setReason] = useState('');
  const [comment, setComment] = useState('');
  const [note, setNote] = useState('');

  async function run(path: string, body?: unknown) {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await adminApi(path, 'POST', csrfToken, body ?? {});
      setMessage(labels.messages.saved);
      router.refresh();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : labels.messages.actionFailed);
    } finally {
      setBusy(false);
    }
  }

  function submitReview(action: string, event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void run(`/api/v1/admin/admissions/${applicationId}/review`, { action, comment, reason });
  }

  function submitApprove(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void run(`/api/v1/admin/admissions/${applicationId}/approve`, {
      ...(sectionId ? { sectionId } : {}),
      ...(existingStudentId.trim() ? { existingStudentId: existingStudentId.trim() } : {}),
      ...(existingGuardianId.trim() ? { existingGuardianId: existingGuardianId.trim() } : {}),
      ...(approveNotes.trim() ? { notes: approveNotes.trim() } : {}),
      duplicateAcknowledged,
    });
  }

  function submitReject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void run(`/api/v1/admin/admissions/${applicationId}/reject`, { reason });
  }

  function submitWaitlist(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void run(`/api/v1/admin/admissions/${applicationId}/waitlist`, { reason });
  }

  function submitWithdraw(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void run(`/api/v1/admin/admissions/${applicationId}/withdraw`, { reason });
  }

  function submitNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void run(`/api/v1/admin/admissions/${applicationId}/notes`, { note });
  }

  const canSubmitNow = canSubmit && ['DRAFT', 'DOCUMENTS_PENDING'].includes(status);
  const canStartReview =
    canReview && ['SUBMITTED', 'DOCUMENTS_PENDING', 'WAITLISTED'].includes(status);
  const canRequestDocuments = canReview && ['SUBMITTED', 'UNDER_REVIEW'].includes(status);
  const canWaitlist =
    canReview && ['SUBMITTED', 'UNDER_REVIEW', 'DOCUMENTS_PENDING'].includes(status);
  const canApproveNow =
    canApprove && ['SUBMITTED', 'UNDER_REVIEW', 'DOCUMENTS_PENDING', 'WAITLISTED'].includes(status);
  const canRejectNow =
    canReject && ['SUBMITTED', 'UNDER_REVIEW', 'DOCUMENTS_PENDING', 'WAITLISTED'].includes(status);
  const canWithdrawNow =
    canWithdraw &&
    ['DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'DOCUMENTS_PENDING', 'WAITLISTED'].includes(status);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {canSubmitNow ? (
          <button
            disabled={busy}
            onClick={() => void run(`/api/v1/admin/admissions/${applicationId}/submit`)}
            className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
          >
            {labels.actions.submit}
          </button>
        ) : null}
        {canStartReview ? (
          <button
            disabled={busy}
            onClick={() =>
              void run(`/api/v1/admin/admissions/${applicationId}/review`, {
                action: 'START_REVIEW',
              })
            }
            className="rounded-lg border border-brand/30 px-4 py-2 text-sm font-semibold text-brand disabled:opacity-60"
          >
            {labels.actions.startReview}
          </button>
        ) : null}
      </div>

      {canRequestDocuments ? (
        <form
          onSubmit={(event) => submitReview('REQUEST_DOCUMENTS', event)}
          className="rounded-xl border border-ink/10 bg-white p-4"
        >
          <label className="block text-sm font-medium text-ink">{labels.fields.comment}</label>
          <textarea
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            rows={2}
            className="mt-1 w-full rounded-lg border border-ink/15 px-3 py-2 text-sm"
          />
          <div className="mt-2 flex gap-2">
            <button disabled={busy} className="rounded-lg border border-ink/15 px-3 py-1.5 text-sm">
              {labels.actions.requestDocuments}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void run(`/api/v1/admin/admissions/${applicationId}/review`, {
                  action: 'RETURN_FOR_CORRECTION',
                  comment,
                })
              }
              className="rounded-lg border border-ink/15 px-3 py-1.5 text-sm"
            >
              {labels.actions.returnForCorrection}
            </button>
          </div>
        </form>
      ) : null}

      {canWaitlist ? (
        <form onSubmit={submitWaitlist} className="rounded-xl border border-ink/10 bg-white p-4">
          <label className="block text-sm font-medium text-ink">{labels.fields.reason}</label>
          <input
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            className="mt-1 w-full rounded-lg border border-ink/15 px-3 py-2 text-sm"
          />
          <button
            disabled={busy}
            className="mt-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-sm text-amber-900"
          >
            {labels.actions.waitlist}
          </button>
        </form>
      ) : null}

      {canApproveNow ? (
        <form
          onSubmit={submitApprove}
          className="space-y-3 rounded-xl border border-green-200 bg-green-50/50 p-4"
        >
          <h3 className="text-sm font-semibold text-green-900">{labels.actions.approve}</h3>
          <p className="text-xs text-green-900/70">{labels.messages.enrollmentPending}</p>
          <label className="block text-sm font-medium text-ink">{labels.fields.section}</label>
          <select
            value={sectionId}
            onChange={(event) => setSectionId(event.target.value)}
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
          >
            <option value="">{labels.fields.allSections}</option>
            {sections.map((section) => (
              <option key={section.id} value={section.id}>
                {section.label}
              </option>
            ))}
          </select>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm font-medium text-ink">
              {labels.fields.existingStudent}
              <input
                value={existingStudentId}
                onChange={(event) => setExistingStudentId(event.target.value)}
                className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 font-mono text-xs"
                placeholder="UUID"
              />
            </label>
            <label className="block text-sm font-medium text-ink">
              {labels.fields.existingGuardian}
              <input
                value={existingGuardianId}
                onChange={(event) => setExistingGuardianId(event.target.value)}
                className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 font-mono text-xs"
                placeholder="UUID"
              />
            </label>
          </div>
          <label className="block text-sm font-medium text-ink">{labels.fields.notes}</label>
          <textarea
            value={approveNotes}
            onChange={(event) => setApproveNotes(event.target.value)}
            rows={2}
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
          />
          <label className="flex items-center gap-2 text-sm text-ink">
            <input
              type="checkbox"
              checked={duplicateAcknowledged}
              onChange={(event) => setDuplicateAcknowledged(event.target.checked)}
              className="h-4 w-4"
            />
            {labels.fields.duplicateAcknowledged}
          </label>
          <button
            disabled={busy}
            className="rounded-lg bg-green-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
          >
            {labels.actions.approve}
          </button>
        </form>
      ) : null}

      {canRejectNow ? (
        <form onSubmit={submitReject} className="rounded-xl border border-red-200 bg-red-50/50 p-4">
          <label className="block text-sm font-medium text-ink">{labels.fields.reason}</label>
          <input
            required
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
          />
          <button
            disabled={busy}
            className="mt-2 rounded-lg border border-red-300 bg-red-100 px-3 py-1.5 text-sm text-red-900"
          >
            {labels.actions.reject}
          </button>
        </form>
      ) : null}

      {canWithdrawNow ? (
        <form onSubmit={submitWithdraw} className="rounded-xl border border-ink/10 bg-white p-4">
          <label className="block text-sm font-medium text-ink">{labels.fields.reason}</label>
          <input
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            className="mt-1 w-full rounded-lg border border-ink/15 px-3 py-2 text-sm"
          />
          <button
            disabled={busy}
            className="mt-2 rounded-lg border border-ink/15 px-3 py-1.5 text-sm"
          >
            {labels.actions.withdraw}
          </button>
        </form>
      ) : null}

      {canNote ? (
        <form onSubmit={submitNote} className="rounded-xl border border-ink/10 bg-white p-4">
          <label className="block text-sm font-medium text-ink">{labels.actions.addNote}</label>
          <textarea
            required
            value={note}
            onChange={(event) => setNote(event.target.value)}
            rows={2}
            className="mt-1 w-full rounded-lg border border-ink/15 px-3 py-2 text-sm"
          />
          <button
            disabled={busy}
            className="mt-2 rounded-lg border border-ink/15 px-3 py-1.5 text-sm"
          >
            {labels.actions.addNote}
          </button>
        </form>
      ) : null}

      {message ? <p className="text-sm text-green-700">{message}</p> : null}
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
    </div>
  );
}
