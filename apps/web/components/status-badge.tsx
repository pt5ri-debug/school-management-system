import type { ReactNode } from 'react';

export type StatusTone = 'ok' | 'error' | 'pending';

const styles: Record<StatusTone, { badge: string; dot: string }> = {
  ok: {
    badge: 'bg-emerald-50 text-emerald-800 ring-emerald-600/20',
    dot: 'bg-emerald-500',
  },
  error: {
    badge: 'bg-rose-50 text-rose-800 ring-rose-600/20',
    dot: 'bg-rose-500',
  },
  pending: {
    badge: 'bg-amber-50 text-amber-800 ring-amber-600/20',
    dot: 'bg-amber-500',
  },
};

export function StatusBadge({ tone, children }: { tone: StatusTone; children: ReactNode }) {
  const style = styles[tone];
  return (
    <span
      role="status"
      className={`inline-flex shrink-0 items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ring-1 ring-inset ${style.badge}`}
    >
      <span className={`h-2 w-2 rounded-full ${style.dot}`} aria-hidden="true" />
      {children}
    </span>
  );
}
