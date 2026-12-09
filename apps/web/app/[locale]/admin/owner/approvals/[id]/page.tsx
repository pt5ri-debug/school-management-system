import { notFound, redirect } from 'next/navigation';
import Link from 'next/link';
import { isLocale } from '@sms/i18n';
import { getServerSession, getServerCsrfToken } from '@/lib/security/server-context';
import { getOwnerAccess } from '@/lib/owner/authority';
import { getApprovalRequestById } from '@/lib/owner/approvals';
import { OwnerShell } from '@/components/owner/owner-shell';
import { OwnerAccessDenied } from '@/components/owner/access-denied';
import { OwnerApprovalActions } from '@/components/owner/approval-actions';
import { OwnerStatusPill } from '@/components/owner/status-pill';
import { ownerLabels } from '@/components/owner/labels';

export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ locale: string; id: string }> };

export default async function OwnerApprovalDetailPage({ params }: PageProps) {
  const { locale, id } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) redirect(`/${locale}/login`);
  const access = await getOwnerAccess(context);
  if (!access) return <OwnerAccessDenied locale={locale} />;
  const request = await getApprovalRequestById(context, id);
  const labels = ownerLabels(locale);
  const branchName = locale === 'ar' ? request.branch.nameAr : request.branch.nameEn;
  return (
    <OwnerShell locale={locale} title={labels.approvalDetail} subtitle={labels.subtitle}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-ink/45">
            {request.reference}
          </p>
          <h3 className="mt-1 text-xl font-semibold text-ink">
            {locale === 'ar'
              ? (request.descriptionAr ?? request.descriptionEn)
              : request.descriptionEn}
          </h3>
          <p className="mt-1 text-sm text-ink/55">
            {request.requestType} · {branchName}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <OwnerStatusPill status={request.status} />
          <Link
            href={`/${locale}/admin/owner/approvals`}
            className="rounded-xl border border-ink/15 px-3 py-2 text-sm font-medium"
          >
            {labels.back}
          </Link>
        </div>
      </div>
      {request.budgetOverrun ? (
        <p className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          {labels.budgetOverrun}
        </p>
      ) : null}
      <div className="grid gap-6 lg:grid-cols-3">
        <section className="space-y-3 rounded-2xl border border-ink/10 bg-card p-5 shadow-sm lg:col-span-2">
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-ink/50">{labels.category}</dt>
              <dd className="font-medium">
                {locale === 'ar' ? request.category.nameAr : request.category.nameEn}
              </dd>
            </div>
            <div>
              <dt className="text-ink/50">{labels.requester}</dt>
              <dd className="font-medium">
                {locale === 'ar' ? request.requestedByUser.nameAr : request.requestedByUser.nameEn}
              </dd>
            </div>
            <div>
              <dt className="text-ink/50">{labels.department}</dt>
              <dd className="font-medium">
                {request.department
                  ? locale === 'ar'
                    ? request.department.nameAr
                    : request.department.nameEn
                  : '—'}
              </dd>
            </div>
            <div>
              <dt className="text-ink/50">{labels.amount}</dt>
              <dd className="font-medium">
                {request.amountMinor === null
                  ? '—'
                  : `${request.amountMinor.toLocaleString(locale)} ${request.currencyCode ?? ''}`}
              </dd>
            </div>
            <div>
              <dt className="text-ink/50">{labels.budgetLine}</dt>
              <dd className="font-medium">
                {request.budgetLine
                  ? `${request.budgetLine.code} · ${locale === 'ar' ? request.budgetLine.nameAr : request.budgetLine.nameEn}`
                  : '—'}
              </dd>
            </div>
            <div>
              <dt className="text-ink/50">{labels.dueDate}</dt>
              <dd className="font-medium">
                {request.dueDate ? request.dueDate.toLocaleDateString(locale) : '—'}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-ink/50">{labels.justification}</dt>
              <dd className="mt-1 whitespace-pre-wrap font-medium">{request.justification}</dd>
            </div>
            {request.returnReason ? (
              <div className="sm:col-span-2">
                <dt className="text-ink/50">{labels.returnForCorrection}</dt>
                <dd className="mt-1 whitespace-pre-wrap font-medium">{request.returnReason}</dd>
              </div>
            ) : null}
            {request.infoRequested ? (
              <div className="sm:col-span-2">
                <dt className="text-ink/50">{labels.requestInfo}</dt>
                <dd className="mt-1 whitespace-pre-wrap font-medium">{request.infoRequested}</dd>
              </div>
            ) : null}
          </dl>
          {request.execution ? (
            <div className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900">
              <p className="font-semibold">{labels.execute}</p>
              <p>
                {request.execution.reference} ·{' '}
                {request.execution.executedAmountMinor.toLocaleString(locale)}{' '}
                {request.execution.currencyCode}
              </p>
              <p>{request.execution.executedAt.toLocaleString(locale)}</p>
            </div>
          ) : null}
        </section>
        <div className="space-y-4">
          <OwnerApprovalActions
            requestId={request.id}
            status={request.status}
            budgetOverrun={request.budgetOverrun}
            amountMinor={request.amountMinor}
            csrfToken={await getServerCsrfToken()}
            labels={labels}
            permissions={{
              decide: access.permissions.approvalDecide,
              review: access.permissions.approvalReview,
              execute: access.permissions.approvalExecute,
              create: access.permissions.approvalCreate,
            }}
          />
          <section className="rounded-2xl border border-ink/10 bg-card p-5 shadow-sm">
            <h3 className="text-sm font-semibold uppercase tracking-[0.14em] text-ink/50">
              {labels.events}
            </h3>
            <ol className="mt-3 space-y-3 text-sm">
              {request.actions.map((action) => (
                <li key={action.id} className="border-s-2 border-brand/30 ps-3">
                  <p className="font-semibold">
                    {action.action} · <OwnerStatusPill status={action.toStatus ?? ''} />
                  </p>
                  <p className="text-ink/55">
                    {action.actor.nameEn} · {action.createdAt.toLocaleString(locale)}
                  </p>
                  {action.reason ? <p className="mt-1 text-ink/70">{action.reason}</p> : null}
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </OwnerShell>
  );
}
