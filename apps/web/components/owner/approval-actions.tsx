'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { adminApi, value } from '@/components/admin/api';
import type { OwnerLabels } from './labels';

const ACTIONS = [
  'SUBMIT',
  'REVIEW',
  'APPROVE',
  'REJECT',
  'RETURN',
  'REQUEST_INFO',
  'ESCALATE',
  'EXECUTE',
  'COMPLETE',
  'CANCEL',
] as const;
type Action = (typeof ACTIONS)[number];

export function OwnerApprovalActions({
  requestId,
  status,
  budgetOverrun,
  amountMinor,
  csrfToken,
  labels,
  permissions,
}: {
  requestId: string;
  status: string;
  budgetOverrun: boolean;
  amountMinor: number | null;
  csrfToken: string | null;
  labels: OwnerLabels;
  permissions: { decide: boolean; review: boolean; execute: boolean; create: boolean };
}) {
  const router = useRouter();
  const available = ACTIONS.filter((action) => {
    if (action === 'SUBMIT')
      return ['DRAFT', 'RETURNED_FOR_CORRECTION'].includes(status) && permissions.create;
    if (action === 'REVIEW')
      return (
        ['DEPARTMENT_REVIEW', 'FINANCIAL_REVIEW', 'HR_REVIEW'].includes(status) &&
        permissions.review
      );
    if (['APPROVE', 'REJECT', 'RETURN', 'REQUEST_INFO'].includes(action))
      return status === 'PENDING_OWNER' && permissions.decide;
    if (action === 'ESCALATE') return !['COMPLETED', 'CANCELLED', 'REJECTED'].includes(status);
    if (action === 'EXECUTE') return status === 'APPROVED' && permissions.execute;
    if (action === 'COMPLETE')
      return (
        ['APPROVED', 'IN_EXECUTION'].includes(status) && (permissions.decide || permissions.execute)
      );
    if (action === 'CANCEL') return !['COMPLETED', 'REJECTED', 'CANCELLED'].includes(status);
    return false;
  });
  const [action, setAction] = useState<Action>(available[0] ?? 'CANCEL');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  if (available.length === 0) return null;

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body: Record<string, unknown> = { action };
    for (const key of [
      'reason',
      'budgetOverrideReason',
      'completionEvidence',
      'executionReference',
      'reviewStage',
    ]) {
      const item = value(form, key);
      if (item) body[key] = item;
    }
    const executed = value(form, 'executedAmountMinor');
    if (executed) body.executedAmountMinor = Number(executed);
    const executionDate = value(form, 'executionDate');
    if (executionDate) body.executionDate = executionDate;
    setPending(true);
    setError(null);
    setSuccess(null);
    try {
      await adminApi(`/api/v1/admin/owner/approvals/${requestId}/actions`, 'POST', csrfToken, body);
      setSuccess(labels.saved);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : labels.failed);
    } finally {
      setPending(false);
    }
  }

  const needsReason = ['REJECT', 'RETURN', 'REQUEST_INFO', 'CANCEL'].includes(action);

  return (
    <form
      onSubmit={onSubmit}
      className="space-y-3 rounded-2xl border border-ink/10 bg-card p-5 shadow-sm"
    >
      <h3 className="text-sm font-semibold uppercase tracking-[0.14em] text-ink/50">
        {labels.actions}
      </h3>
      {error ? <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{error}</p> : null}
      {success ? (
        <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{success}</p>
      ) : null}
      <label className="block space-y-1 text-sm">
        <span className="font-medium text-ink">{labels.actions}</span>
        <select
          value={action}
          onChange={(event) => setAction(event.target.value as Action)}
          className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
        >
          {available.map((item) => (
            <option key={item} value={item}>
              {item.replaceAll('_', ' ')}
            </option>
          ))}
        </select>
      </label>
      {action === 'REVIEW' ? (
        <label className="block space-y-1 text-sm">
          <span className="font-medium text-ink">Review stage</span>
          <select
            name="reviewStage"
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          >
            <option value="DEPARTMENT">DEPARTMENT</option>
            <option value="FINANCIAL">FINANCIAL</option>
            <option value="HR">HR</option>
          </select>
        </label>
      ) : null}
      <label className="block space-y-1 text-sm">
        <span className="font-medium text-ink">
          {labels.reason}
          {needsReason ? ' *' : ''}
        </span>
        <textarea
          name="reason"
          required={needsReason}
          rows={3}
          maxLength={4000}
          className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
        />
      </label>
      {action === 'APPROVE' && budgetOverrun ? (
        <label className="block space-y-1 text-sm">
          <span className="font-medium text-rose-800">{labels.budgetOverrideReason} *</span>
          <textarea
            name="budgetOverrideReason"
            required
            rows={2}
            maxLength={2000}
            className="w-full rounded-lg border border-rose-300 bg-white px-3 py-2"
          />
        </label>
      ) : null}
      {action === 'EXECUTE' ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-sm">
            <span className="font-medium text-ink">{labels.executionAmount}</span>
            <input
              name="executedAmountMinor"
              type="number"
              min={1}
              max={amountMinor ?? undefined}
              required
              className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
            />
          </label>
          <label className="space-y-1 text-sm">
            <span className="font-medium text-ink">{labels.executionReference}</span>
            <input
              name="executionReference"
              required
              minLength={2}
              maxLength={120}
              className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
            />
          </label>
          <label className="space-y-1 text-sm">
            <span className="font-medium text-ink">{labels.dueDate}</span>
            <input
              name="executionDate"
              type="date"
              className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
            />
          </label>
        </div>
      ) : null}
      {action === 'COMPLETE' ? (
        <label className="block space-y-1 text-sm">
          <span className="font-medium text-ink">{labels.completionEvidence}</span>
          <textarea
            name="completionEvidence"
            rows={3}
            maxLength={4000}
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          />
        </label>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
      >
        {pending ? '…' : action.replaceAll('_', ' ')}
      </button>
    </form>
  );
}
