import { notFound, redirect } from 'next/navigation';
import Link from 'next/link';
import { isLocale } from '@sms/i18n';
import { getServerSession } from '@/lib/security/server-context';
import { getOwnerAccess } from '@/lib/owner/authority';
import { listDecisions } from '@/lib/owner/decisions';
import { OwnerShell } from '@/components/owner/owner-shell';
import { OwnerAccessDenied } from '@/components/owner/access-denied';
import { OwnerStatusPill } from '@/components/owner/status-pill';
import { ownerLabels } from '@/components/owner/labels';

export const dynamic = 'force-dynamic';

type PageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ page?: string; status?: string; assignedToMe?: string }>;
};

export default async function OwnerDecisionsPage({ params, searchParams }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) redirect(`/${locale}/login`);
  const access = await getOwnerAccess(context);
  if (!access) return <OwnerAccessDenied locale={locale} />;
  const labels = ownerLabels(locale);
  const query = await searchParams;
  const page = Math.max(1, Number(query.page ?? '1') || 1);
  const result = await listDecisions(context, {
    page,
    pageSize: 25,
    status: query.status || undefined,
    assignedToMe: query.assignedToMe === 'yes',
  });
  return (
    <OwnerShell locale={locale} title={labels.decisions} subtitle={labels.subtitle}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <form method="get" className="flex flex-wrap items-end gap-2 text-sm">
          <label>
            {labels.status}
            <select
              name="status"
              defaultValue={query.status ?? ''}
              className="mt-1 block rounded-lg border border-ink/15 px-3 py-2"
            >
              <option value="">{labels.all}</option>
              {['DRAFT', 'ISSUED', 'ACKNOWLEDGED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'].map(
                (status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ),
              )}
            </select>
          </label>
          <label className="flex items-center gap-2 pb-2">
            <input
              type="checkbox"
              name="assignedToMe"
              value="yes"
              defaultChecked={query.assignedToMe === 'yes'}
            />
            {labels.assignedTo}
          </label>
          <button type="submit" className="rounded-xl border border-ink/15 px-4 py-2 font-semibold">
            {labels.filter}
          </button>
        </form>
        {access.permissions.decisionManage ? (
          <Link
            href={`/${locale}/admin/owner/decisions/new`}
            className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white"
          >
            {labels.addDecision}
          </Link>
        ) : null}
      </div>
      <div className="overflow-x-auto rounded-2xl border border-ink/10 bg-card shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-ink/5 text-xs uppercase tracking-[0.12em] text-ink/50">
            <tr>
              <th className="px-4 py-3 text-start">{labels.decisionNumber}</th>
              <th className="px-4 py-3 text-start">{labels.titleEn}</th>
              <th className="px-4 py-3 text-start">{labels.assignedTo}</th>
              <th className="px-4 py-3 text-start">{labels.priority}</th>
              <th className="px-4 py-3 text-start">{labels.dueDate}</th>
              <th className="px-4 py-3 text-start">{labels.status}</th>
            </tr>
          </thead>
          <tbody>
            {result.items.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-ink/50">
                  {labels.noRecords}
                </td>
              </tr>
            ) : (
              result.items.map((decision) => (
                <tr key={decision.id} className="border-t border-ink/5">
                  <td className="px-4 py-3">
                    <Link
                      href={`/${locale}/admin/owner/decisions/${decision.id}`}
                      className="font-semibold text-brand underline"
                    >
                      {decision.decisionNumber}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    {locale === 'ar' ? decision.titleAr : decision.titleEn}
                  </td>
                  <td className="px-4 py-3">
                    {decision.assignedTo
                      ? locale === 'ar'
                        ? decision.assignedTo.nameAr
                        : decision.assignedTo.nameEn
                      : '—'}
                  </td>
                  <td className="px-4 py-3">{decision.priority}</td>
                  <td className="px-4 py-3">
                    {decision.dueDate ? decision.dueDate.toLocaleDateString(locale) : '—'}
                  </td>
                  <td className="px-4 py-3">
                    <OwnerStatusPill status={decision.effectiveStatus} />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </OwnerShell>
  );
}
