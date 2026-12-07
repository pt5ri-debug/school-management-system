import Link from 'next/link';
import { listInvoices } from '@/lib/finance/invoices';
import {
  getFinanceOptions,
  branchOptions,
  yearOptions,
  studentOptions,
  sectionOptions,
} from '@/lib/finance/page-options';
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

export default async function InvoicesPage({ params }: { params: Promise<{ locale: string }> }) {
  const page = await requireFinancePage(params, ['finance.invoice.view', 'finance.dashboard.view']);
  if (!page.allowed)
    return <FinanceForbidden message={page.dictionary.admin.finance.messages.forbidden} />;
  const { locale, context, dictionary, csrfToken } = page;
  const labels = dictionary.admin.finance;
  const [invoices, options] = await Promise.all([
    listInvoices(context, { pageSize: 100 }),
    getFinanceOptions(context),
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
        title={labels.nav.invoices}
        subtitle={labels.overview.invoicesText}
        locale={locale}
        labels={labels}
      />
      <section className="mb-8 rounded-2xl border border-ink/10 bg-white p-5">
        <h3 className="mb-4 text-lg font-semibold">{labels.actions.generate}</h3>
        <FinanceForm
          endpoint="/api/v1/admin/finance/invoices"
          csrfToken={csrfToken}
          successMessage={labels.messages.generated}
          errorMessage={labels.messages.actionFailed}
          submitLabel={labels.actions.generate}
          fields={[
            {
              name: 'branchId',
              label: labels.fields.branch,
              type: 'select',
              required: true,
              options: branchOptions(options, locale),
            },
            {
              name: 'academicYearId',
              label: labels.fields.academicYear,
              type: 'select',
              required: true,
              options: yearOptions(options),
            },
            {
              name: 'studentId',
              label: labels.fields.student,
              type: 'select',
              options: studentOptions(options, locale),
            },
            {
              name: 'sectionId',
              label: labels.fields.section,
              type: 'select',
              options: sectionOptions(options, locale),
            },
            {
              name: 'billingPeriodKey',
              label: 'Billing period key',
              required: true,
              defaultValue: 'ANNUAL',
            },
            { name: 'autoIssue', label: labels.actions.issue, type: 'checkbox' },
            { name: 'notes', label: labels.fields.notes, type: 'textarea' },
          ]}
        />
      </section>
      {invoices.items.length === 0 ? (
        <EmptyState message={labels.messages.noData} />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-ink/10 bg-white">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-ink/60">
              <tr>
                <th className="px-3 py-2 text-start">{labels.fields.invoiceNumber}</th>
                <th className="px-3 py-2 text-start">{labels.fields.student}</th>
                <th className="px-3 py-2 text-start">{labels.fields.total}</th>
                <th className="px-3 py-2 text-start">{labels.fields.balance}</th>
                <th className="px-3 py-2 text-start">{labels.fields.status}</th>
                <th className="px-3 py-2 text-start">{labels.actions.view}</th>
              </tr>
            </thead>
            <tbody>
              {invoices.items.map((invoice) => (
                <tr key={invoice.id} className="border-t border-ink/5">
                  <td className="px-3 py-2 font-mono">{invoice.invoiceNumber}</td>
                  <td className="px-3 py-2">
                    {locale === 'ar' ? invoice.studentNameAr : invoice.studentNameEn}
                  </td>
                  <td className="px-3 py-2">
                    <Money
                      minor={invoice.totalMinor}
                      currencyCode={invoice.currencyCode}
                      precision={precision.get(invoice.currencyCode) ?? 2}
                    />
                  </td>
                  <td className="px-3 py-2">
                    <Money
                      minor={invoice.balanceMinor}
                      currencyCode={invoice.currencyCode}
                      precision={precision.get(invoice.currencyCode) ?? 2}
                    />
                  </td>
                  <td className="px-3 py-2">
                    <StatusBadge
                      status={invoice.status}
                      label={
                        labels.statuses[invoice.status as keyof typeof labels.statuses] ??
                        invoice.status
                      }
                    />
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/${locale}/admin/finance/invoices/${invoice.id}/print`}
                        className="text-brand underline"
                      >
                        {labels.actions.print}
                      </Link>
                      {invoice.status === 'DRAFT' ? (
                        <FinanceActionButton
                          endpoint={`/api/v1/admin/finance/invoices/${invoice.id}`}
                          label={labels.actions.issue}
                          csrfToken={csrfToken}
                          body={{ action: 'ISSUE' }}
                          successMessage={labels.messages.saved}
                        />
                      ) : null}
                      {invoice.status !== 'CANCELLED' && invoice.status !== 'PAID' ? (
                        <FinanceActionButton
                          endpoint={`/api/v1/admin/finance/invoices/${invoice.id}`}
                          label={labels.actions.cancel}
                          csrfToken={csrfToken}
                          body={{
                            action: 'CANCEL',
                            reason: 'Cancelled from finance administration',
                          }}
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
