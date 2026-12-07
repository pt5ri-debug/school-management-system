import { getStudentFinancialAccount } from '@/lib/finance/accounts';
import { requireFinancePage } from '@/lib/finance/page-auth';
import { FinanceForbidden } from '@/components/finance/finance-ui';
import { formatMoney } from '@/lib/finance/money';

export const dynamic = 'force-dynamic';

export default async function AccountPrintPage({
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
  const studentId = Array.isArray(query.studentId) ? query.studentId[0] : query.studentId;
  if (!studentId) return <p className="p-8 text-sm">{labels.messages.noData}</p>;
  const account = await getStudentFinancialAccount(context, studentId);
  return (
    <article className="mx-auto max-w-3xl space-y-6 bg-white p-8 print:p-0">
      <header className="border-b border-ink/20 pb-4">
        <h1 className="text-2xl font-semibold">{labels.print.statement}</h1>
        <p className="text-sm text-ink/60">
          {locale === 'ar' ? account.student.nameAr : account.student.nameEn} —{' '}
          {account.student.studentNumber}
        </p>
        <p className="text-sm text-ink/60">
          {locale === 'ar' ? account.student.branchNameAr : account.student.branchNameEn}
        </p>
      </header>
      <section className="grid gap-2 text-sm sm:grid-cols-3">
        {Object.entries(account.summary).map(([key, value]) => (
          <p key={key} className="rounded border border-ink/10 p-2">
            <strong>{key}:</strong> <span className="font-mono">{String(value)}</span>
          </p>
        ))}
      </section>
      <section>
        <h2 className="mb-2 font-semibold">{labels.nav.invoices}</h2>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-ink/20">
              <th className="py-2 text-start">{labels.fields.invoiceNumber}</th>
              <th className="py-2 text-end">{labels.fields.total}</th>
              <th className="py-2 text-end">{labels.fields.balance}</th>
              <th className="py-2 text-end">{labels.fields.status}</th>
            </tr>
          </thead>
          <tbody>
            {account.invoices.map((invoice) => (
              <tr key={invoice.id} className="border-b border-ink/5">
                <td className="py-1 font-mono">{invoice.invoiceNumber}</td>
                <td className="py-1 text-end font-mono">{formatMoney(invoice.totalMinor, 2)}</td>
                <td className="py-1 text-end font-mono">{formatMoney(invoice.balanceMinor, 2)}</td>
                <td className="py-1 text-end">
                  {labels.statuses[invoice.status as keyof typeof labels.statuses] ??
                    invoice.status}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section>
        <h2 className="mb-2 font-semibold">{labels.nav.payments}</h2>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-ink/20">
              <th className="py-2 text-start">{labels.fields.receiptNumber}</th>
              <th className="py-2 text-end">{labels.fields.amount}</th>
              <th className="py-2 text-end">{labels.fields.status}</th>
            </tr>
          </thead>
          <tbody>
            {account.payments.map((payment) => (
              <tr key={payment.id} className="border-b border-ink/5">
                <td className="py-1 font-mono">{payment.receiptNumber}</td>
                <td className="py-1 text-end font-mono">{formatMoney(payment.amountMinor, 2)}</td>
                <td className="py-1 text-end">
                  {labels.statuses[payment.status as keyof typeof labels.statuses] ??
                    payment.status}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <footer className="border-t border-ink/20 pt-3 text-xs text-ink/60">
        {labels.print.reprintNote}
      </footer>
    </article>
  );
}
