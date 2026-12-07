import Link from 'next/link';
import type { ReactNode } from 'react';
import type { Dictionary } from '@sms/i18n';
import type { AuthContext } from '@/lib/security/session';
import { hasAnyPermission } from '@/lib/security/authorization';
import { LIBRARY_PERMISSIONS } from '@/lib/library/constants';

export function LibraryHeader({
  locale,
  dictionary,
  context,
  active,
}: {
  locale: 'en' | 'ar';
  dictionary: Dictionary;
  context: AuthContext;
  active: string;
}) {
  const t = dictionary.admin.library;
  const items = [
    {
      key: 'overview',
      href: `/${locale}/admin/library`,
      permissions: [LIBRARY_PERMISSIONS.dashboardView],
    },
    {
      key: 'catalog',
      href: `/${locale}/admin/library/catalog`,
      permissions: [LIBRARY_PERMISSIONS.catalogView],
    },
    {
      key: 'copies',
      href: `/${locale}/admin/library/copies`,
      permissions: [LIBRARY_PERMISSIONS.copiesView],
    },
    {
      key: 'borrowers',
      href: `/${locale}/admin/library/borrowers`,
      permissions: [LIBRARY_PERMISSIONS.borrowersView],
    },
    {
      key: 'loans',
      href: `/${locale}/admin/library/loans`,
      permissions: [LIBRARY_PERMISSIONS.loansView],
    },
    {
      key: 'returns',
      href: `/${locale}/admin/library/returns`,
      permissions: [LIBRARY_PERMISSIONS.loansView],
    },
    {
      key: 'reservations',
      href: `/${locale}/admin/library/reservations`,
      permissions: [LIBRARY_PERMISSIONS.reservationsView],
    },
    {
      key: 'overdue',
      href: `/${locale}/admin/library/overdue`,
      permissions: [LIBRARY_PERMISSIONS.loansView],
    },
    {
      key: 'incidents',
      href: `/${locale}/admin/library/incidents`,
      permissions: [LIBRARY_PERMISSIONS.incidentsView],
    },
    {
      key: 'inventory',
      href: `/${locale}/admin/library/inventory`,
      permissions: [LIBRARY_PERMISSIONS.copiesView],
    },
    {
      key: 'reports',
      href: `/${locale}/admin/library/reports`,
      permissions: [LIBRARY_PERMISSIONS.reportsView],
    },
    {
      key: 'settings',
      href: `/${locale}/admin/library/settings`,
      permissions: [LIBRARY_PERMISSIONS.settingsManage],
    },
  ] as const;
  return (
    <header className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
            {t.title}
          </p>
          <h1 className="mt-1 text-2xl font-semibold text-slate-900">{t.title}</h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-600">{t.subtitle}</p>
        </div>
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          {t.messages.localOnly}
        </div>
      </div>
      <nav className="flex flex-wrap gap-2 border-b border-slate-200 pb-3" aria-label={t.title}>
        {items
          .filter((item) => hasAnyPermission(context, item.permissions))
          .map((item) => (
            <Link
              key={item.key}
              href={item.href}
              className={`rounded-md px-3 py-1.5 text-sm font-medium ${
                active === item.key
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {t.nav[item.key]}
            </Link>
          ))}
      </nav>
    </header>
  );
}

export function LibraryPageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="text-xl font-semibold text-slate-900">{title}</h2>
        {subtitle ? <p className="mt-1 max-w-3xl text-sm text-slate-600">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}

export function StatusPill({ label, tone = 'slate' }: { label: string; tone?: string }) {
  const tones: Record<string, string> = {
    green: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    amber: 'bg-amber-50 text-amber-800 border-amber-200',
    red: 'bg-rose-50 text-rose-700 border-rose-200',
    blue: 'bg-sky-50 text-sky-700 border-sky-200',
    slate: 'bg-slate-100 text-slate-700 border-slate-200',
    violet: 'bg-violet-50 text-violet-700 border-violet-200',
  };
  return (
    <span
      className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${tones[tone] ?? tones.slate}`}
    >
      {label}
    </span>
  );
}

export function EmptyState({ message }: { message: string }) {
  return (
    <div className="rounded-lg border border-dashed border-slate-300 p-6 text-sm text-slate-500">
      {message}
    </div>
  );
}

export function LibraryTable({
  columns,
  rows,
  empty,
}: {
  columns: string[];
  rows: ReactNode[][];
  empty: string;
}) {
  if (rows.length === 0) return <EmptyState message={empty} />;
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="min-w-full divide-y divide-slate-200 text-sm">
        <thead className="bg-slate-50">
          <tr>
            {columns.map((column) => (
              <th key={column} className="px-3 py-2 text-start font-semibold text-slate-600">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((row, index) => (
            <tr key={index} className="align-top">
              {row.map((cell, cellIndex) => (
                <td key={cellIndex} className="px-3 py-2 text-slate-700">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: string | number;
  hint?: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-slate-900">{value}</p>
      {hint ? <p className="mt-1 text-xs text-slate-500">{hint}</p> : null}
    </div>
  );
}
