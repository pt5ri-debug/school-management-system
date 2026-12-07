import Link from 'next/link';
import { listPayments } from '@/lib/finance/payments';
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
import { FinanceActionButton } from '@/components/finance/finance-client';
import { PaymentForm } from '@/components/finance/payment-form';
import {
  EmptyState,
  FinanceForbidden,
  FinanceHeader,
  Money,
  StatusBadge,
} from '@/components/finance/finance-ui';

export const dynamic = 'force-dynamic';

export default async function PaymentsPage({ params }: { params: Promise<{ locale: string }> }) {
  const page = await requireFinancePage(params, ['finance.payment.view', 'finance.dashboard.view']);
  if (!page.allowed)
    return <FinanceForbidden message={page.dictionary.admin.finance.messages.forbidden} />;
  const { locale, context, dictionary, csrfToken } = page;
  const labels = dictionary.admin.finance;
  const [payments, options, invoices] = await Promise.all([
    listPayments(context, { pageSize: 100 }),
    getFinanceOptions(context),
    withSqliteRetry(() =>
      prisma.invoice.findMany({
        where: {
          organizationId: context.user.organizationId,
          balanceMinor: { gt: 0 },
          status: { in: ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'] },
        },
        include: { student: { include: { personProfile: true } } },
        orderBy: { dueDate: 'asc' },
        take: 300,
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
        title={labels.nav.payments}
        subtitle={labels.overview.paymentsText}
        locale={locale}
        labels={labels}
      />
      <section className="mb-8 rounded-2xl border border-ink/10 bg-white p-5">
        <h3 className="mb-4 text-lg font-semibold">{labels.actions.registerPayment}</h3>
        <PaymentForm
          csrfToken={csrfToken}
          branches={branchOptions(options, locale)}
          students={studentOptions(options, locale)}
          methods={methodOptions(options, locale)}
          currencies={currencyOptions(options)}
          invoices={invoices.map((invoice) => ({
            value: invoice.id,
            label: `${invoice.invoiceNumber} — ${locale === 'ar' ? invoice.student.personProfile.nameAr : invoice.student.personProfile.nameEn} — ${invoice.balanceMinor} ${invoice.currencyCode}`,
            balanceMinor: invoice.balanceMinor,
          }))}
          labels={{
            branch: labels.fields.branch,
            student: labels.fields.student,
            paymentDate: labels.fields.paymentDate,
            paymentMethod: labels.fields.paymentMethod,
            currency: labels.fields.currency,
            amountMinor: labels.fields.amountMinor,
            idempotencyKey: labels.fields.idempotencyKey,
            reference: labels.fields.reference,
            notes: labels.fields.notes,
            invoice: labels.fields.invoice,
            allocations: labels.fields.allocations,
            submit: labels.actions.registerPayment,
            saved: labels.messages.saved,
            failed: labels.messages.actionFailed,
          }}
        />
      </section>
      {payments.items.length === 0 ? (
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
                <th className="px-3 py-2 text-start">{labels.actions.view}</th>
              </tr>
            </thead>
            <tbody>
              {payments.items.map((payment) => (
                <tr key={payment.id} className="border-t border-ink/5">
                  <td className="px-3 py-2 font-mono">{payment.receiptNumber}</td>
                  <td className="px-3 py-2">
                    {locale === 'ar' ? payment.studentNameAr : payment.studentNameEn}
                  </td>
                  <td className="px-3 py-2">
                    <Money
                      minor={payment.amountMinor}
                      currencyCode={payment.currencyCode}
                      precision={precision.get(payment.currencyCode) ?? 2}
                    />
                  </td>
                  <td className="px-3 py-2">
                    <StatusBadge
                      status={payment.status}
                      label={
                        labels.statuses[payment.status as keyof typeof labels.statuses] ??
                        payment.status
                      }
                    />
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/${locale}/admin/finance/payments/${payment.id}/print`}
                        className="text-brand underline"
                      >
                        {labels.actions.print}
                      </Link>
                      {payment.status === 'CONFIRMED' ? (
                        <FinanceActionButton
                          endpoint={`/api/v1/admin/finance/payments/${payment.id}/reverse`}
                          label={labels.actions.reverse}
                          csrfToken={csrfToken}
                          body={{ reason: 'Reversed from finance administration' }}
                          confirmation={labels.messages.confirm}
                          successMessage={labels.messages.saved}
                          variant="danger"
                        />
                      ) : null}
                    </div>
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
