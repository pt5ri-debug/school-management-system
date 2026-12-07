import { listAdjustments } from '@/lib/finance/adjustments';
import { getFinanceOptions } from '@/lib/finance/page-options';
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

export default async function AdjustmentsPage({ params }: { params: Promise<{ locale: string }> }) {
  const page = await requireFinancePage(params, [
    'finance.adjustment.view',
    'finance.dashboard.view',
  ]);
  if (!page.allowed)
    return <FinanceForbidden message={page.dictionary.admin.finance.messages.forbidden} />;
  const { locale, context, dictionary, csrfToken } = page;
  const labels = dictionary.admin.finance;
  const [adjustments, options, invoices] = await Promise.all([
    listAdjustments(context, { pageSize: 100 }),
    getFinanceOptions(context),
    withSqliteRetry(() =>
      prisma.invoice.findMany({
        where: {
          organizationId: context.user.organizationId,
          status: { in: ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'] },
        },
        orderBy: { dueDate: 'asc' },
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
        title={labels.nav.adjustments}
        subtitle={labels.overview.refundsText}
        locale={locale}
        labels={labels}
      />
      <section className="mb-8 rounded-2xl border border-ink/10 bg-white p-5">
        <h3 className="mb-4 text-lg font-semibold">{labels.actions.add}</h3>
        <FinanceForm
          endpoint="/api/v1/admin/finance/adjustments"
          csrfToken={csrfToken}
          successMessage={labels.messages.saved}
          errorMessage={labels.messages.actionFailed}
          submitLabel={labels.actions.add}
          fields={[
            {
              name: 'invoiceId',
              label: labels.fields.invoice,
              type: 'select',
              required: true,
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
              options: ['CREDIT_NOTE', 'DEBIT_NOTE', 'DISCOUNT', 'REFUND'].map((value) => ({
                value,
                label: value,
              })),
            },
            {
              name: 'amountMinor',
              label: labels.fields.amountMinor,
              type: 'number',
              required: true,
            },
            { name: 'reason', label: labels.fields.reason, type: 'textarea', required: true },
          ]}
        />
      </section>
      {adjustments.items.length === 0 ? (
        <EmptyState message={labels.messages.noData} />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-ink/10 bg-white">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-ink/60">
              <tr>
                <th className="px-3 py-2 text-start">{labels.fields.invoiceNumber}</th>
                <th className="px-3 py-2 text-start">{labels.fields.type}</th>
                <th className="px-3 py-2 text-start">{labels.fields.amount}</th>
                <th className="px-3 py-2 text-start">{labels.fields.status}</th>
                <th className="px-3 py-2 text-start">{labels.actions.apply}</th>
              </tr>
            </thead>
            <tbody>
              {adjustments.items.map((adjustment) => (
                <tr key={adjustment.id} className="border-t border-ink/5">
                  <td className="px-3 py-2 font-mono">{adjustment.invoiceNumber}</td>
                  <td className="px-3 py-2">{adjustment.type}</td>
                  <td className="px-3 py-2">
                    <Money
                      minor={adjustment.amountMinor}
                      currencyCode={adjustment.currencyCode}
                      precision={precision.get(adjustment.currencyCode) ?? 2}
                    />
                  </td>
                  <td className="px-3 py-2">
                    <StatusBadge
                      status={adjustment.status}
                      label={
                        labels.statuses[adjustment.status as keyof typeof labels.statuses] ??
                        adjustment.status
                      }
                    />
                  </td>
                  <td className="px-3 py-2">
                    {adjustment.status === 'REQUESTED' ? (
                      <FinanceActionButton
                        endpoint={`/api/v1/admin/finance/adjustments/${adjustment.id}`}
                        label={labels.actions.approve}
                        csrfToken={csrfToken}
                        body={{ action: 'APPROVE' }}
                        successMessage={labels.messages.saved}
                      />
                    ) : adjustment.status === 'APPROVED' ? (
                      <FinanceActionButton
                        endpoint={`/api/v1/admin/finance/adjustments/${adjustment.id}`}
                        label={labels.actions.apply}
                        csrfToken={csrfToken}
                        body={{ action: 'APPLY' }}
                        successMessage={labels.messages.saved}
                        variant="primary"
                      />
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
