import { notFound, redirect } from 'next/navigation';
import Link from 'next/link';
import { isLocale } from '@sms/i18n';
import { getServerSession, getServerCsrfToken } from '@/lib/security/server-context';
import { getOwnerAccess } from '@/lib/owner/authority';
import { getDecision } from '@/lib/owner/decisions';
import { OwnerShell } from '@/components/owner/owner-shell';
import { OwnerAccessDenied } from '@/components/owner/access-denied';
import { OwnerDecisionActions } from '@/components/owner/decision-actions';
import { OwnerStatusPill } from '@/components/owner/status-pill';
import { ownerLabels } from '@/components/owner/labels';

export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ locale: string; id: string }> };

export default async function OwnerDecisionDetailPage({ params }: PageProps) {
  const { locale, id } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) redirect(`/${locale}/login`);
  const access = await getOwnerAccess(context);
  if (!access) return <OwnerAccessDenied locale={locale} />;
  const decision = await getDecision(context, id);
  const labels = ownerLabels(locale);
  return (
    <OwnerShell
      locale={locale}
      title={locale === 'ar' ? decision.titleAr : decision.titleEn}
      subtitle={labels.decisionDetail}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <OwnerStatusPill status={decision.effectiveStatus} />
          <span className="text-sm text-ink/55">
            {decision.decisionNumber} · {decision.priority}
          </span>
        </div>
        <Link
          href={`/${locale}/admin/owner/decisions`}
          className="rounded-xl border border-ink/15 px-3 py-2 text-sm font-medium"
        >
          {labels.back}
        </Link>
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <section className="space-y-4 rounded-2xl border border-ink/10 bg-card p-5 shadow-sm lg:col-span-2">
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-ink/50">{labels.assignedTo}</dt>
              <dd className="font-medium">
                {decision.assignedTo
                  ? locale === 'ar'
                    ? decision.assignedTo.nameAr
                    : decision.assignedTo.nameEn
                  : '—'}
              </dd>
            </div>
            <div>
              <dt className="text-ink/50">{labels.dueDate}</dt>
              <dd className="font-medium">
                {decision.dueDate ? decision.dueDate.toLocaleDateString(locale) : '—'}
              </dd>
            </div>
            <div>
              <dt className="text-ink/50">{labels.effectiveDate}</dt>
              <dd className="font-medium">
                {decision.effectiveDate ? decision.effectiveDate.toLocaleDateString(locale) : '—'}
              </dd>
            </div>
            <div>
              <dt className="text-ink/50">{labels.issuedAt}</dt>
              <dd className="font-medium">
                {decision.issuedAt ? decision.issuedAt.toLocaleString(locale) : '—'}
              </dd>
            </div>
          </dl>
          <div>
            <h3 className="text-sm font-semibold text-ink">{labels.bodyEn}</h3>
            <p className="mt-2 whitespace-pre-wrap text-sm text-ink/75">
              {locale === 'ar' ? decision.bodyAr : decision.bodyEn}
            </p>
          </div>
          <div>
            <h3 className="text-sm font-semibold text-ink">{labels.acknowledgements}</h3>
            <ul className="mt-2 space-y-1 text-sm text-ink/70">
              {decision.acknowledgements.map((ack) => (
                <li key={ack.id}>
                  {locale === 'ar' ? ack.user.nameAr : ack.user.nameEn} ·{' '}
                  {ack.acknowledgedAt.toLocaleString(locale)}
                </li>
              ))}
              {decision.acknowledgements.length === 0 ? <li>{labels.noRecords}</li> : null}
            </ul>
          </div>
        </section>
        <div className="space-y-4">
          <OwnerDecisionActions
            decisionId={decision.id}
            status={decision.status}
            assignedToMe={decision.assignedToUserId === context.user.id}
            csrfToken={await getServerCsrfToken()}
            labels={labels}
            canManage={access.permissions.decisionManage}
            canAcknowledge={access.permissions.decisionAcknowledge}
          />
          <section className="rounded-2xl border border-ink/10 bg-card p-5 shadow-sm">
            <h3 className="text-sm font-semibold uppercase tracking-[0.14em] text-ink/50">
              {labels.events}
            </h3>
            <ol className="mt-3 space-y-3 text-sm">
              {decision.events.map((event) => (
                <li key={event.id} className="border-s-2 border-brand/30 ps-3">
                  <p className="font-semibold">{event.action}</p>
                  <p className="text-ink/55">
                    {event.actor.nameEn} · {event.createdAt.toLocaleString(locale)}
                  </p>
                  {event.reason ? <p className="mt-1 text-ink/70">{event.reason}</p> : null}
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </OwnerShell>
  );
}
