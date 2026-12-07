import { listRefunds } from '@/lib/finance/refunds';
import {
  getFinanceOptions,
  branchOptions,
  studentOptions,
  methodOptions,
  currencyOptions,
} from '@/lib/finance/page-options';
import { prisma } from '@/lib/db';
import { withSqliteRetry } from '@/lib/sqlite-retry';
import { requireFinancePage } from '@/lib/finance/page-auth';
import { FinanceActionButton, FinanceForm } from '@/components/finance/finance-client';
import {
  EmptyState,
  FinanceForbidden,
  FinanceHeader,
  Money,
  StatusBadge,
} from '@/components/finance/finance-ui';

export const dynamic = 'force-dynamic';

export default async function RefundsPage({ params }: { params: Promise<{ locale: string }> }) {
  const page = await requireFinancePage(params, ['finance.refund.view', 'finance.dashboard.view']);
  if (!page.allowed)
    return <FinanceForbidden message={page.dictionary.admin.finance.messages.forbidden} />;
  const { locale, context, dictionary, csrfToken } = page;
  const labels = dictionary.admin.finance;
  const [refunds, options, payments] = await Promise.all([
    listRefunds(context, { pageSize: 100 }),
    getFinanceOptions(context),
    withSqliteRetry(() =>
      prisma.payment.findMany({
        where: { organizationId: context.user.organizationId, status: 'CONFIRMED' },
        include: { student: { include: { personProfile: true } } },
        orderBy: { paymentDate: 'desc' },
        take: 200,
      }),
    ),
  ]);
  const precision = new Map(
    options.currencies.map((entry) => [
      entry.currency.code,
      entry.precisionOverride ?? entry.currency.minorUnits,
    ]),
  );
  return (
    <div>
      <FinanceHeader
        title={labels.nav.refunds}
        subtitle={labels.overview.refundsText}
        locale={locale}
        labels={labels}
      />
      <section className="mb-8 rounded-2xl border border-ink/10 bg-white p-5">
        <h3 className="mb-4 text-lg font-semibold">{labels.actions.add}</h3>
        <FinanceForm
          endpoint="/api/v1/admin/finance/refunds"
          csrfToken={csrfToken}
          successMessage={labels.messages.saved}
          errorMessage={labels.messages.actionFailed}
          submitLabel={labels.actions.add}
          fields={[
            {
              name: 'branchId',
              label: labels.fields.branch,
              type: 'select',
              required: true,
              options: branchOptions(options, locale),
            },
            {
              name: 'studentId',
              label: labels.fields.student,
              type: 'select',
              required: true,
              options: studentOptions(options, locale),
            },
            {
              name: 'paymentId',
              label: labels.fields.payment,
              type: 'select',
              options: payments.map((payment) => ({
                value: payment.id,
                label: `${payment.receiptNumber} — ${locale === 'ar' ? payment.student.personProfile.nameAr : payment.student.personProfile.nameEn} — ${payment.amountMinor} ${payment.currencyCode}`,
              })),
            },
            {
              name: 'amountMinor',
              label: labels.fields.amountMinor,
              type: 'number',
              required: true,
            },
            {
              name: 'currencyCode',
              label: labels.fields.currency,
              type: 'select',
              required: true,
              options: currencyOptions(options),
            },
            {
              name: 'paymentMethodId',
              label: labels.fields.paymentMethod,
              type: 'select',
              options: methodOptions(options, locale),
            },
            { name: 'reason', label: labels.fields.reason, type: 'textarea', required: true },
          ]}
        />
      </section>
      {refunds.items.length === 0 ? (
        <EmptyState message={labels.messages.noData} />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-ink/10 bg-white">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-ink/60">
              <tr>
                <th className="px-3 py-2 text-start">{labels.fields.receiptNumber}</th>
                <th className="px-3 py-2 text-start">{labels.fields.student}</th>
                <th className="px-3 py-2 text-start">{labels.fields.amount}</th>
                <th className="px-3 py-2 text-start">{labels.fields.status}</th>
                <th className="px-3 py-2 text-start">{labels.actions.approve}</th>
              </tr>
            </thead>
            <tbody>
              {refunds.items.map((refund) => (
                <tr key={refund.id} className="border-t border-ink/5">
                  <td className="px-3 py-2 font-mono">{refund.refundNumber}</td>
                  <td className="px-3 py-2">
                    {locale === 'ar' ? refund.studentNameAr : refund.studentNameEn}
                  </td>
                  <td className="px-3 py-2">
                    <Money
                      minor={refund.amountMinor}
                      currencyCode={refund.currencyCode}
                      precision={precision.get(refund.currencyCode) ?? 2}
                    />
                  </td>
                  <td className="px-3 py-2">
                    <StatusBadge
                      status={refund.status}
                      label={
                        labels.statuses[refund.status as keyof typeof labels.statuses] ??
                        refund.status
                      }
                    />
                  </td>
                  <td className="px-3 py-2">
                    {refund.status === 'REQUESTED' || refund.status === 'APPROVED' ? (
                      <div className="flex flex-wrap gap-2">
                        {refund.status === 'REQUESTED' ? (
                          <>
                            <FinanceActionButton
                              endpoint={`/api/v1/admin/finance/refunds/${refund.id}`}
                              label={labels.actions.approve}
                              csrfToken={csrfToken}
                              body={{ action: 'APPROVE' }}
                              successMessage={labels.messages.saved}
                            />
                            <FinanceActionButton
                              endpoint={`/api/v1/admin/finance/refunds/${refund.id}`}
                              label={labels.actions.reject}
                              csrfToken={csrfToken}
                              body={{
                                action: 'REJECT',
                                reason: 'Rejected from finance administration',
                              }}
                              successMessage={labels.messages.saved}
                              variant="danger"
                            />
                          </>
                        ) : null}
                        {refund.status === 'APPROVED' ? (
                          <FinanceActionButton
                            endpoint={`/api/v1/admin/finance/refunds/${refund.id}`}
                            label={labels.actions.execute}
                            csrfToken={csrfToken}
                            body={{ action: 'EXECUTE' }}
                            confirmation={labels.messages.confirm}
                            successMessage={labels.messages.saved}
                            variant="primary"
                          />
                        ) : null}
                      </div>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
