'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { adminApi, value } from '@/components/admin/api';
import type { OwnerLabels } from './labels';

const ACTIONS = ['ISSUE', 'ACKNOWLEDGE', 'START', 'COMPLETE', 'CANCEL'] as const;
type Action = (typeof ACTIONS)[number];

export function OwnerDecisionActions({
  decisionId,
  status,
  assignedToMe,
  csrfToken,
  labels,
  canManage,
  canAcknowledge,
}: {
  decisionId: string;
  status: string;
  assignedToMe: boolean;
  csrfToken: string | null;
  labels: OwnerLabels;
  canManage: boolean;
  canAcknowledge: boolean;
}) {
  const router = useRouter();
  const available = ACTIONS.filter((action) => {
    if (action === 'ISSUE') return status === 'DRAFT' && canManage;
    if (action === 'ACKNOWLEDGE')
      return ['ISSUED', 'ACKNOWLEDGED', 'IN_PROGRESS'].includes(status) && canAcknowledge;
    if (action === 'START')
      return (
        ['ISSUED', 'ACKNOWLEDGED', 'IN_PROGRESS'].includes(status) && (canManage || assignedToMe)
      );
    if (action === 'COMPLETE')
      return ['ACKNOWLEDGED', 'IN_PROGRESS'].includes(status) && (canManage || assignedToMe);
    if (action === 'CANCEL') return !['COMPLETED', 'CANCELLED'].includes(status) && canManage;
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
    for (const key of ['reason', 'completionEvidence', 'note']) {
      const item = value(form, key);
      if (item) body[key] = item;
    }
    setPending(true);
    setError(null);
    setSuccess(null);
    try {
      await adminApi(
        `/api/v1/admin/owner/decisions/${decisionId}/actions`,
        'POST',
        csrfToken,
        body,
      );
      setSuccess(labels.saved);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : labels.failed);
    } finally {
      setPending(false);
    }
  }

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
      <label className="block space-y-1 text-sm">
        <span className="font-medium text-ink">{labels.reason}</span>
        <textarea
          name="reason"
          rows={3}
          maxLength={4000}
          className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
        />
      </label>
      {action === 'ACKNOWLEDGE' ? (
        <label className="block space-y-1 text-sm">
          <span className="font-medium text-ink">{labels.notes}</span>
          <input
            name="note"
            maxLength={2000}
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          />
        </label>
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
