import { notFound, redirect } from 'next/navigation';
import Link from 'next/link';
import { isLocale } from '@sms/i18n';
import { getServerSession } from '@/lib/security/server-context';
import { getOwnerAccess } from '@/lib/owner/authority';
import { getOwnerHistory } from '@/lib/owner/oversight';
import { OwnerShell } from '@/components/owner/owner-shell';
import { OwnerAccessDenied } from '@/components/owner/access-denied';
import { OwnerStatusPill } from '@/components/owner/status-pill';
import { ownerLabels } from '@/components/owner/labels';

export const dynamic = 'force-dynamic';

type PageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ page?: string; type?: 'APPROVAL' | 'DECISION' | 'BUDGET' }>;
};

export default async function OwnerHistoryPage({ params, searchParams }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) redirect(`/${locale}/login`);
  const access = await getOwnerAccess(context);
  if (!access || !access.permissions.reportView) return <OwnerAccessDenied locale={locale} />;
  const labels = ownerLabels(locale);
  const query = await searchParams;
  const page = Math.max(1, Number(query.page ?? '1') || 1);
  const type = query.type ?? 'APPROVAL';
  const result = await getOwnerHistory(context, { page, pageSize: 25, type });
  return (
    <OwnerShell locale={locale} title={labels.history} subtitle={labels.subtitle}>
      <form method="get" className="flex items-end gap-2 text-sm">
        <label>
          {labels.details}
          <select
            name="type"
            defaultValue={type}
            className="mt-1 block rounded-lg border border-ink/15 px-3 py-2"
          >
            <option value="APPROVAL">{labels.approvals}</option>
            <option value="DECISION">{labels.decisions}</option>
            <option value="BUDGET">{labels.budgets}</option>
          </select>
        </label>
        <button type="submit" className="rounded-xl border border-ink/15 px-4 py-2 font-semibold">
          {labels.filter}
        </button>
      </form>
      <div className="overflow-x-auto rounded-2xl border border-ink/10 bg-card shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-ink/5 text-xs uppercase tracking-[0.12em] text-ink/50">
            <tr>
              <th className="px-4 py-3 text-start">{labels.created}</th>
              <th className="px-4 py-3 text-start">{labels.actions}</th>
              <th className="px-4 py-3 text-start">{labels.details}</th>
              <th className="px-4 py-3 text-start">{labels.user}</th>
            </tr>
          </thead>
          <tbody>
            {result.items.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-ink/50">
                  {labels.noRecords}
                </td>
              </tr>
            ) : (
              result.items.map((item) => {
                const record = item as Record<string, unknown>;
                const actor = record.actor as
                  { nameEn: string; nameAr: string; email: string } | undefined;
                const action = String(record.action ?? '');
                const createdAt =
                  record.createdAt instanceof Date
                    ? record.createdAt
                    : new Date(String(record.createdAt));
                const request = record.request as { id: string; reference: string } | undefined;
                const decision = record.decision as
                  | { id: string; decisionNumber: string; titleEn: string; titleAr: string }
                  | undefined;
                const budget = record.budget as
                  { id: string; nameEn: string; nameAr: string } | undefined;
                return (
                  <tr key={String(record.id)} className="border-t border-ink/5">
                    <td className="px-4 py-3">{createdAt.toLocaleString(locale)}</td>
                    <td className="px-4 py-3">
                      <OwnerStatusPill status={action} />
                    </td>
                    <td className="px-4 py-3">
                      {request ? (
                        <Link
                          href={`/${locale}/admin/owner/approvals/${request.id}`}
                          className="text-brand underline"
                        >
                          {request.reference}
                        </Link>
                      ) : null}
                      {decision ? (
                        <Link
                          href={`/${locale}/admin/owner/decisions/${decision.id}`}
                          className="text-brand underline"
                        >
                          {decision.decisionNumber} ·{' '}
                          {locale === 'ar' ? decision.titleAr : decision.titleEn}
                        </Link>
                      ) : null}
                      {budget ? (
                        <Link
                          href={`/${locale}/admin/owner/budgets/${budget.id}`}
                          className="text-brand underline"
                        >
                          {locale === 'ar' ? budget.nameAr : budget.nameEn}
                        </Link>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      {actor ? (locale === 'ar' ? actor.nameAr : actor.nameEn) : '—'}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </OwnerShell>
  );
}
