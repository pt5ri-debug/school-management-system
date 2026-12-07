import Link from 'next/link';
import { getStudentFinancialAccount } from '@/lib/finance/accounts';
import {
  getFinanceOptions,
  branchOptions,
  yearOptions,
  studentOptions,
} from '@/lib/finance/page-options';
import { requireFinancePage } from '@/lib/finance/page-auth';
import {
  EmptyState,
  FinanceForbidden,
  FinanceHeader,
  Money,
  StatusBadge,
} from '@/components/finance/finance-ui';

export const dynamic = 'force-dynamic';

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function StudentAccountPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const page = await requireFinancePage(params, ['finance.account.view']);
  if (!page.allowed)
    return <FinanceForbidden message={page.dictionary.admin.finance.messages.forbidden} />;
  const { locale, context, dictionary } = page;
  const labels = dictionary.admin.finance;
  const query = await searchParams;
  const studentId = single(query.studentId);
  const options = await getFinanceOptions(context);
  const precision = new Map(
    options.currencies.map((entry) => [
      entry.currency.code,
      entry.precisionOverride ?? entry.currency.minorUnits,
    ]),
  );
  const account = studentId
    ? await getStudentFinancialAccount(context, studentId, {
        branchId: single(query.branchId),
        academicYearId: single(query.academicYearId),
      })
    : null;
  return (
    <div>
      <FinanceHeader
        title={labels.nav.account}
        subtitle={labels.overview.reportsText}
        locale={locale}
        labels={labels}
      />
      <form
        method="get"
        className="mb-6 grid gap-3 rounded-2xl border border-ink/10 bg-white p-5 sm:grid-cols-3"
      >
        <label className="space-y-1 text-sm">
          <span className="block font-medium">{labels.fields.student}</span>
          <select
            name="studentId"
            defaultValue={studentId ?? ''}
            className="w-full rounded-lg border border-ink/15 px-3 py-2"
          >
            <option value="">—</option>
            {studentOptions(options, locale).map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="block font-medium">{labels.fields.branch}</span>
          <select
            name="branchId"
            defaultValue={single(query.branchId) ?? ''}
            className="w-full rounded-lg border border-ink/15 px-3 py-2"
          >
            <option value="">—</option>
            {branchOptions(options, locale).map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="block font-medium">{labels.fields.academicYear}</span>
          <select
            name="academicYearId"
            defaultValue={single(query.academicYearId) ?? ''}
            className="w-full rounded-lg border border-ink/15 px-3 py-2"
          >
            <option value="">—</option>
            {yearOptions(options).map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-end">
          <button
            type="submit"
            className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white"
          >
            {labels.actions.view}
          </button>
        </div>
      </form>
      {!account ? (
        <EmptyState message={labels.messages.noData} />
      ) : (
        <div className="space-y-6">
          <section className="rounded-2xl border border-ink/10 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-semibold">
                  {locale === 'ar' ? account.student.nameAr : account.student.nameEn}
                </h3>
                <p className="text-sm text-ink/60">
                  {account.student.studentNumber} —{' '}
                  {locale === 'ar' ? account.student.branchNameAr : account.student.branchNameEn}
                </p>
              </div>
              <Link
                href={`/${locale}/admin/finance/account/print?studentId=${account.student.id}`}
                className="rounded-lg border border-ink/15 px-4 py-2 text-sm font-semibold"
              >
                {labels.actions.print}
              </Link>
            </div>
            <dl className="mt-4 grid gap-3 sm:grid-cols-3">
              {Object.entries(account.summary).map(([key, value]) => (
                <div key={key} className="rounded-lg border border-ink/10 p-3">
                  <dt className="text-xs uppercase text-ink/50">{key}</dt>
                  <dd className="mt-1 font-mono tabular-nums">{String(value)}</dd>
                </div>
              ))}
            </dl>
          </section>
          <section className="rounded-2xl border border-ink/10 bg-white p-5">
            <h3 className="mb-3 text-lg font-semibold">{labels.nav.invoices}</h3>
            {account.invoices.length === 0 ? (
              <EmptyState message={labels.messages.noData} />
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-ink/60">
                    <tr>
                      <th className="px-3 py-2 text-start">{labels.fields.invoiceNumber}</th>
                      <th className="px-3 py-2 text-start">{labels.fields.total}</th>
                      <th className="px-3 py-2 text-start">{labels.fields.balance}</th>
                      <th className="px-3 py-2 text-start">{labels.fields.status}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {account.invoices.map((invoice) => (
                      <tr key={invoice.id} className="border-t border-ink/5">
                        <td className="px-3 py-2 font-mono">{invoice.invoiceNumber}</td>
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
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          <section className="rounded-2xl border border-ink/10 bg-white p-5">
            <h3 className="mb-3 text-lg font-semibold">{labels.nav.payments}</h3>
            {account.payments.length === 0 ? (
              <EmptyState message={labels.messages.noData} />
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-ink/60">
                    <tr>
                      <th className="px-3 py-2 text-start">{labels.fields.receiptNumber}</th>
                      <th className="px-3 py-2 text-start">{labels.fields.amount}</th>
                      <th className="px-3 py-2 text-start">{labels.fields.status}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {account.payments.map((payment) => (
                      <tr key={payment.id} className="border-t border-ink/5">
                        <td className="px-3 py-2 font-mono">{payment.receiptNumber}</td>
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
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
