'use client';

import { useCallback, useEffect, useState } from 'react';
import { StatusBadge } from './status-badge';

export type ApiState = 'checking' | 'online' | 'offline';

export interface ApiStatusLabels {
  title: string;
  hint: string;
  errorHint: string;
  checking: string;
  online: string;
  offline: string;
  refresh: string;
}

export function ApiStatusCard({
  apiBaseUrl,
  labels,
}: {
  apiBaseUrl: string;
  labels: ApiStatusLabels;
}) {
  const [state, setState] = useState<ApiState>('checking');

  const check = useCallback(async () => {
    setState('checking');
    try {
      const response = await fetch(`${apiBaseUrl}/health/ready`, {
        cache: 'no-store',
        headers: { accept: 'application/json' },
      });
      setState(response.ok ? 'online' : 'offline');
    } catch {
      setState('offline');
    }
  }, [apiBaseUrl]);

  useEffect(() => {
    void check();
  }, [check]);

  const label =
    state === 'checking' ? labels.checking : state === 'online' ? labels.online : labels.offline;
  const tone = state === 'online' ? 'ok' : state === 'offline' ? 'error' : 'pending';

  return (
    <article className="flex flex-col rounded-2xl border border-ink/10 bg-card p-5 shadow-sm">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold text-ink">{labels.title}</h3>
          <p className="mt-2 text-sm leading-6 text-ink/65">{labels.hint}</p>
        </div>
        <StatusBadge tone={tone}>{label}</StatusBadge>
      </div>

      {state === 'offline' ? (
        <p className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">
          {labels.errorHint}
        </p>
      ) : null}

      <div className="mt-auto pt-5">
        <button
          type="button"
          onClick={() => void check()}
          className="rounded-lg border border-ink/15 px-3 py-2 text-sm font-medium text-ink transition hover:border-brand hover:text-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        >
          {labels.refresh}
        </button>
      </div>
    </article>
  );
}
