const COLORS: Record<string, string> = {
  DRAFT: 'bg-slate-100 text-slate-700',
  SUBMITTED: 'bg-sky-100 text-sky-800',
  DEPARTMENT_REVIEW: 'bg-indigo-100 text-indigo-800',
  FINANCIAL_REVIEW: 'bg-indigo-100 text-indigo-800',
  HR_REVIEW: 'bg-indigo-100 text-indigo-800',
  PENDING_OWNER: 'bg-amber-100 text-amber-900',
  APPROVED: 'bg-emerald-100 text-emerald-800',
  REJECTED: 'bg-rose-100 text-rose-800',
  RETURNED_FOR_CORRECTION: 'bg-orange-100 text-orange-800',
  IN_EXECUTION: 'bg-cyan-100 text-cyan-800',
  COMPLETED: 'bg-emerald-100 text-emerald-800',
  CANCELLED: 'bg-slate-100 text-slate-600',
  ISSUED: 'bg-sky-100 text-sky-800',
  ACKNOWLEDGED: 'bg-indigo-100 text-indigo-800',
  IN_PROGRESS: 'bg-cyan-100 text-cyan-800',
  OVERDUE: 'bg-rose-100 text-rose-800',
  SUPERSEDED: 'bg-slate-100 text-slate-600',
};

export function OwnerStatusPill({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${COLORS[status] ?? 'bg-slate-100 text-slate-700'}`}
    >
      {status.replaceAll('_', ' ')}
    </span>
  );
}
