import { listDiscounts } from '@/lib/finance/discounts';
import {
  getFinanceOptions,
  branchOptions,
  studentOptions,
  itemOptions,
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

export default async function DiscountsPage({ params }: { params: Promise<{ locale: string }> }) {
  const page = await requireFinancePage(params, [
    'finance.discount.view',
    'finance.dashboard.view',
  ]);
  if (!page.allowed)
    return <FinanceForbidden message={page.dictionary.admin.finance.messages.forbidden} />;
  const { locale, context, dictionary, csrfToken } = page;
  const labels = dictionary.admin.finance;
  const [discounts, options, invoices] = await Promise.all([
    listDiscounts(context, { pageSize: 100 }),
    getFinanceOptions(context),
    withSqliteRetry(() =>
      prisma.invoice.findMany({
        where: {
          organizationId: context.user.organizationId,
          balanceMinor: { gt: 0 },
          status: { in: ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'] },
        },
        orderBy: { dueDate: 'asc' },
        take: 200,
      }),
    ),
  ]);
  return (
    <div>
      <FinanceHeader
        title={labels.nav.discounts}
        subtitle={labels.overview.discountsText}
        locale={locale}
        labels={labels}
      />
      <section className="mb-8 rounded-2xl border border-ink/10 bg-white p-5">
        <h3 className="mb-4 text-lg font-semibold">{labels.actions.add}</h3>
        <FinanceForm
          endpoint="/api/v1/admin/finance/discounts"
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
              name: 'feeItemId',
              label: labels.fields.feeItem,
              type: 'select',
              options: itemOptions(options, locale),
            },
            {
              name: 'invoiceId',
              label: labels.fields.invoice,
              type: 'select',
              options: invoices.map((invoice) => ({
                value: invoice.id,
                label: `${invoice.invoiceNumber} — ${invoice.balanceMinor} ${invoice.currencyCode}`,
              })),
            },
            {
              name: 'type',
              label: labels.fields.type,
              type: 'select',
              required: true,
              options: [
                { value: 'FIXED', label: 'FIXED' },
                { value: 'PERCENTAGE', label: 'PERCENTAGE' },
              ],
            },
            { name: 'amountMinor', label: labels.fields.amountMinor, type: 'number' },
            { name: 'basisPoints', label: labels.fields.basisPoints, type: 'number' },
            { name: 'reason', label: labels.fields.reason, type: 'textarea', required: true },
            { name: 'effectiveFrom', label: labels.fields.from, type: 'date', required: true },
            { name: 'effectiveTo', label: labels.fields.to, type: 'date' },
          ]}
        />
      </section>
      {discounts.items.length === 0 ? (
        <EmptyState message={labels.messages.noData} />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-ink/10 bg-white">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-ink/60">
              <tr>
                <th className="px-3 py-2 text-start">{labels.fields.student}</th>
                <th className="px-3 py-2 text-start">{labels.fields.type}</th>
                <th className="px-3 py-2 text-start">{labels.fields.amount}</th>
                <th className="px-3 py-2 text-start">{labels.fields.status}</th>
                <th className="px-3 py-2 text-start">{labels.actions.approve}</th>
              </tr>
            </thead>
            <tbody>
              {discounts.items.map((discount) => (
                <tr key={discount.id} className="border-t border-ink/5">
                  <td className="px-3 py-2">
                    {locale === 'ar' ? discount.studentNameAr : discount.studentNameEn}
                  </td>
                  <td className="px-3 py-2">
                    {discount.type}
                    {discount.basisPoints ? ` (${discount.basisPoints} bp)` : ''}
                  </td>
                  <td className="px-3 py-2">
                    {discount.amountMinor === null ? (
                      '—'
                    ) : (
                      <Money minor={discount.amountMinor} currencyCode="" precision={2} />
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <StatusBadge
                      status={discount.status}
                      label={
                        labels.statuses[discount.status as keyof typeof labels.statuses] ??
                        discount.status
                      }
                    />
                  </td>
                  <td className="px-3 py-2">
                    {discount.status === 'REQUESTED' ? (
                      <div className="flex gap-2">
                        <FinanceActionButton
                          endpoint={`/api/v1/admin/finance/discounts/${discount.id}`}
                          label={labels.actions.approve}
                          csrfToken={csrfToken}
                          body={{ action: 'APPROVE' }}
                          successMessage={labels.messages.saved}
                        />
                        <FinanceActionButton
                          endpoint={`/api/v1/admin/finance/discounts/${discount.id}`}
                          label={labels.actions.reject}
                          csrfToken={csrfToken}
                          body={{
                            action: 'REJECT',
                            reason: 'Rejected from finance administration',
                          }}
                          successMessage={labels.messages.saved}
                          variant="danger"
                        />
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
