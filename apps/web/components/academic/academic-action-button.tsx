'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

export function AcademicActionButton({
  endpoint,
  csrfToken,
  label,
  confirmMessage,
  variant = 'neutral',
  method = 'POST',
  body,
}: {
  endpoint: string;
  csrfToken: string | null;
  label: string;
  confirmMessage?: string;
  variant?: 'neutral' | 'danger';
  method?: 'POST' | 'PATCH';
  body?: Record<string, unknown>;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    if (confirmMessage && !window.confirm(confirmMessage)) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(endpoint, {
        method,
        headers: {
          'x-csrf-token': csrfToken ?? '',
          ...(body ? { 'content-type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { message?: string } | null;
        throw new Error(body?.message ?? 'The action could not be completed.');
      }
      router.refresh();
    } catch (actionError) {
      setError(
        actionError instanceof Error ? actionError.message : 'The action could not be completed.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={run}
        disabled={busy}
        className={
          variant === 'danger'
            ? 'rounded-md border border-red-200 px-2 py-1 text-xs font-medium text-red-700 disabled:opacity-50'
            : 'rounded-md border border-ink/15 px-2 py-1 text-xs font-medium text-ink/75 disabled:opacity-50'
        }
      >
        {busy ? '…' : label}
      </button>
      {error ? <span className="text-xs text-red-700">{error}</span> : null}
    </span>
  );
}
