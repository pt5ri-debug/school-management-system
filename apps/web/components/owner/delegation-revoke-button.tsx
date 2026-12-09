'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { adminApi } from '@/components/admin/api';
import type { OwnerLabels } from './labels';

export function OwnerDelegationRevokeButton({
  delegationId,
  csrfToken,
  labels,
}: {
  delegationId: string;
  csrfToken: string | null;
  labels: OwnerLabels;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function revoke() {
    if (!reason.trim()) {
      setError(labels.reason);
      return;
    }
    setPending(true);
    setError(null);
    try {
      await adminApi(`/api/v1/admin/owner/delegations/${delegationId}/revoke`, 'POST', csrfToken, {
        reason,
      });
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : labels.failed);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex gap-2">
        <input
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder={labels.reason}
          className="w-36 rounded-lg border border-ink/15 px-2 py-1 text-xs"
        />
        <button
          type="button"
          onClick={revoke}
          disabled={pending}
          className="rounded-lg border border-rose-200 px-2 py-1 text-xs font-semibold text-rose-800 disabled:opacity-50"
        >
          {labels.revoke}
        </button>
      </div>
      {error ? <p className="text-xs text-rose-700">{error}</p> : null}
    </div>
  );
}
