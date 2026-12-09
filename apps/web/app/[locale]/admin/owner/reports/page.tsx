import { notFound, redirect } from 'next/navigation';
import Link from 'next/link';
import { isLocale } from '@sms/i18n';
import { getServerSession } from '@/lib/security/server-context';
import { getOwnerAccess } from '@/lib/owner/authority';
import { OwnerShell } from '@/components/owner/owner-shell';
import { OwnerAccessDenied } from '@/components/owner/access-denied';
import { ownerLabels } from '@/components/owner/labels';

export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ locale: string }> };

export default async function OwnerReportsPage({ params }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) redirect(`/${locale}/login`);
  const access = await getOwnerAccess(context);
  if (!access || !access.permissions.reportView) return <OwnerAccessDenied locale={locale} />;
  const labels = ownerLabels(locale);
  return (
    <OwnerShell locale={locale} title={labels.reports} subtitle={labels.subtitle}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Link
          href={`/${locale}/admin/owner/oversight`}
          className="rounded-2xl border border-ink/10 bg-card p-6 shadow-sm hover:border-brand/30"
        >
          <h3 className="text-lg font-semibold text-ink">{labels.oversight}</h3>
          <p className="mt-2 text-sm text-ink/60">{labels.oversightSummary}</p>
        </Link>
        <Link
          href={`/${locale}/admin/owner/history`}
          className="rounded-2xl border border-ink/10 bg-card p-6 shadow-sm hover:border-brand/30"
        >
          <h3 className="text-lg font-semibold text-ink">{labels.history}</h3>
          <p className="mt-2 text-sm text-ink/60">{labels.events}</p>
        </Link>
        {access.permissions.reportView ? (
          <a
            href="/api/v1/admin/owner/reports/oversight/export"
            className="rounded-2xl border border-ink/10 bg-card p-6 shadow-sm hover:border-brand/30"
          >
            <h3 className="text-lg font-semibold text-ink">{labels.export}</h3>
            <p className="mt-2 text-sm text-ink/60">CSV</p>
          </a>
        ) : null}
      </div>
    </OwnerShell>
  );
}
