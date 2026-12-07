'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { Dictionary } from '@sms/i18n';

export function ExamWorkflowButtons({
  examId,
  status,
  csrfToken,
  labels,
}: {
  examId: string;
  status: string;
  csrfToken: string | null;
  labels: Dictionary['admin']['exams'];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: 'publish' | 'close' | 'reopen') {
    let body: Record<string, unknown> | undefined;
    if (action === 'reopen') {
      const reason = window.prompt(labels.messages.reasonRequired);
      if (!reason || reason.trim().length < 5) {
        setError(labels.messages.reasonRequired);
        return;
      }
      body = { reason: reason.trim() };
    } else if (
      !window.confirm(action === 'publish' ? labels.actions.publish : labels.actions.close)
    ) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/v1/admin/exams/${examId}/${action}`, {
        method: 'POST',
        headers: {
          'x-csrf-token': csrfToken ?? '',
          ...(body ? { 'content-type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { message?: string } | null;
        throw new Error(payload?.message ?? labels.actions.actionFailed);
      }
      router.refresh();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : labels.actions.actionFailed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {status === 'DRAFT' ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => run('publish')}
          className="rounded-lg bg-brand px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-60"
        >
          {labels.actions.publish}
        </button>
      ) : null}
      {status === 'PUBLISHED' ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => run('close')}
          className="rounded-lg border border-ink/15 px-3 py-1.5 text-sm font-medium text-ink/75 disabled:opacity-60"
        >
          {labels.actions.close}
        </button>
      ) : null}
      {status === 'PUBLISHED' || status === 'CLOSED' ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => run('reopen')}
          className="rounded-lg border border-amber-300 px-3 py-1.5 text-sm font-medium text-amber-800 disabled:opacity-60"
        >
          {labels.actions.reopen}
        </button>
      ) : null}
      {error ? <span className="text-xs text-red-700">{error}</span> : null}
    </div>
  );
}
