import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { prisma } from '@/lib/db';
import { getServerSession } from '@/lib/security/server-context';
import { hasAnyPermission } from '@/lib/security/authorization';
import { SecurityError } from '@/lib/security/errors';
import { formatMinor } from '@/lib/reporting/shared';
import { isDashboardWorkspaceKey, workspaceByKey } from '@/lib/dashboard/constants';
import { getWorkspaceSnapshot } from '@/lib/dashboard/workspaces';

export const dynamic = 'force-dynamic';

type PageProps = {
  params: Promise<{ locale: string; workspace: string }>;
  searchParams: Promise<{ branchId?: string | string[] }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale, workspace } = await params;
  if (!isLocale(locale) || !isDashboardWorkspaceKey(workspace)) return {};
  const definition = workspaceByKey(workspace);
  return { title: definition ? (locale === 'ar' ? definition.nameAr : definition.nameEn) : '' };
}

function formatMetric(
  value: number,
  unit: string,
  precision: number,
  currency: string,
  locale: string,
) {
  if (unit === 'currency') return `${formatMinor(value, precision)} ${currency}`;
  if (unit === 'percent') return `${value.toLocaleString(locale)}%`;
  return value.toLocaleString(locale);
}

export default async function WorkspacePage({ params, searchParams }: PageProps) {
  const { locale, workspace } = await params;
  if (!isLocale(locale) || !isDashboardWorkspaceKey(workspace)) notFound();
  const definition = workspaceByKey(workspace);
  if (!definition) notFound();
  const context = await getServerSession();
  if (!context) redirect(`/${locale}/login`);
  const labels = getDictionary(locale).dashboard;
  if (!hasAnyPermission(context, definition.permissions)) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6">
        <h2 className="text-lg font-semibold text-rose-900">{labels.accessDenied}</h2>
        <p className="mt-2 text-sm text-rose-800">{labels.noPermission}</p>
        <Link
          href={`/${locale}/admin`}
          className="mt-4 inline-block text-sm font-semibold text-rose-900 underline"
        >
          {labels.nav.dashboard}
        </Link>
      </div>
    );
  }
  const query = await searchParams;
  const requestedBranchId = typeof query.branchId === 'string' ? query.branchId : null;
  let snapshot;
  try {
    snapshot = await getWorkspaceSnapshot(context, workspace, requestedBranchId);
  } catch (error) {
    if (error instanceof SecurityError && (error.status === 403 || error.status === 404)) {
      return (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6">
          <h2 className="text-lg font-semibold text-rose-900">{labels.accessDenied}</h2>
          <p className="mt-2 text-sm text-rose-800">{error.message}</p>
        </div>
      );
    }
    throw error;
  }
  const branches = await prisma.branch.findMany({
    where: {
      organizationId: context.user.organizationId,
      isActive: true,
      ...(context.allBranches ? {} : { id: { in: [...context.branchIds] } }),
    },
    select: { id: true, nameEn: true, nameAr: true },
    orderBy: { nameEn: 'asc' },
  });
  const visibleMetrics = snapshot.metrics.filter(
    (metric) =>
      !metric.sensitive ||
      hasAnyPermission(context, [
        'finance.dashboard.view',
        'payroll.dashboard.view',
        'hr.confidential.view',
        'procurement.cost.view',
      ]),
  );
  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-ink/10 bg-card p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">
              {labels.workspaceTitle}
            </p>
            <h2 className="mt-2 text-2xl font-semibold text-ink">
              {locale === 'ar' ? definition.nameAr : definition.nameEn}
            </h2>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-ink/60">
              {locale === 'ar' ? definition.descriptionAr : definition.descriptionEn}
            </p>
          </div>
          <div className="rounded-2xl bg-brand/10 px-4 py-3 text-xs text-ink/65">
            <p>
              {labels.generatedAt}: {new Date(snapshot.generatedAt).toLocaleString(locale)}
            </p>
            <p className="mt-1">
              {labels.branch}:{' '}
              {snapshot.branchId
                ? branches.find((branch) => branch.id === snapshot.branchId)?.[
                    locale === 'ar' ? 'nameAr' : 'nameEn'
                  ]
                : labels.allBranches}
            </p>
          </div>
        </div>
        <form method="get" className="mt-4 flex flex-wrap items-end gap-2">
          <label className="text-sm font-medium text-ink">
            {labels.branch}
            <select
              name="branchId"
              defaultValue={requestedBranchId ?? ''}
              className="mt-1 block min-w-56 rounded-xl border border-ink/15 bg-white px-3 py-2 text-sm"
            >
              <option value="">{labels.allBranches}</option>
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {locale === 'ar' ? branch.nameAr : branch.nameEn}
                </option>
              ))}
            </select>
          </label>
          <button
            type="submit"
            className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white"
          >
            {labels.refresh}
          </button>
        </form>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {visibleMetrics.length === 0 ? (
          <p className="rounded-2xl border border-ink/10 bg-card p-5 text-sm text-ink/55 sm:col-span-2 xl:col-span-4">
            {labels.noMetrics}
          </p>
        ) : (
          visibleMetrics.map((metric) => (
            <div
              key={metric.key}
              className="rounded-2xl border border-ink/10 bg-card p-5 shadow-sm"
            >
              <p className="text-sm text-ink/55">
                {locale === 'ar' ? metric.labelAr : metric.labelEn}
              </p>
              <p className="mt-2 text-2xl font-semibold text-ink">
                {formatMetric(
                  metric.value,
                  metric.unit,
                  snapshot.currencyPrecision,
                  snapshot.currencyCode,
                  locale,
                )}
              </p>
            </div>
          ))
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-ink/10 bg-card p-6 shadow-sm">
          <h3 className="text-lg font-semibold text-ink">{labels.pending}</h3>
          <ul className="mt-4 divide-y divide-ink/10 text-sm">
            {snapshot.pending.length === 0 ? (
              <li className="py-3 text-ink/50">{labels.noPending}</li>
            ) : (
              snapshot.pending.map((item) => (
                <li key={item.key} className="flex items-center justify-between gap-3 py-3">
                  <span className={item.severity === 'warning' ? 'text-amber-800' : 'text-ink/75'}>
                    {locale === 'ar' ? item.labelAr : item.labelEn}
                  </span>
                  <span className="flex items-center gap-3">
                    <span className="font-semibold text-ink">
                      {item.count.toLocaleString(locale)}
                    </span>
                    <Link
                      href={`/${locale}${item.href}`}
                      className="text-xs font-semibold text-brand hover:underline"
                    >
                      {labels.viewAll}
                    </Link>
                  </span>
                </li>
              ))
            )}
          </ul>
        </section>
        <section className="rounded-2xl border border-ink/10 bg-card p-6 shadow-sm">
          <h3 className="text-lg font-semibold text-ink">{labels.shortcuts}</h3>
          <div className="mt-4 flex flex-wrap gap-2">
            {definition.shortcuts.map((shortcut) => (
              <Link
                key={`${shortcut.href}-${shortcut.labelEn}`}
                href={`/${locale}${shortcut.href}`}
                className="rounded-xl border border-ink/10 px-3 py-2 text-sm text-ink/70 transition hover:border-brand/30 hover:text-brand"
              >
                {locale === 'ar' ? shortcut.labelAr : shortcut.labelEn}
              </Link>
            ))}
          </div>
          {snapshot.notes.length > 0 ? (
            <div className="mt-6 space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-[0.16em] text-ink/45">
                {labels.owner.notes}
              </h4>
              {snapshot.notes.map((note) => (
                <p key={note} className="text-xs leading-5 text-ink/55">
                  {note}
                </p>
              ))}
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}
