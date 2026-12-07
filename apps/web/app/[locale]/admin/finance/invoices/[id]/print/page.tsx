import { getInvoice } from '@/lib/finance/invoices';
import { requireFinancePage } from '@/lib/finance/page-auth';
import { FinanceForbidden } from '@/components/finance/finance-ui';
import { formatMoney } from '@/lib/finance/money';

export const dynamic = 'force-dynamic';

export default async function InvoicePrintPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const page = await requireFinancePage(params, ['finance.invoice.view']);
  if (!page.allowed)
    return <FinanceForbidden message={page.dictionary.admin.finance.messages.forbidden} />;
  const { locale, context, dictionary } = page;
  const labels = dictionary.admin.finance;
  const { id } = await params;
  const invoice = await getInvoice(context, id);
  const precision = 2;
  return (
    <article className="mx-auto max-w-3xl space-y-6 bg-white p-8 print:p-0">
      <header className="flex items-start justify-between border-b border-ink/20 pb-4">
        <div>
          <h1 className="text-2xl font-semibold">{labels.print.invoice}</h1>
          <p className="text-sm text-ink/60">
            {invoice.branch.nameEn} — {invoice.branch.nameAr}
          </p>
        </div>
        <div className="text-end text-sm">
          <p className="font-mono">{invoice.invoiceNumber}</p>
          <p>{invoice.issueDate ? invoice.issueDate.toISOString().slice(0, 10) : '—'}</p>
        </div>
      </header>
      <section className="grid gap-2 text-sm sm:grid-cols-2">
        <p>
          <strong>{labels.print.student}:</strong>{' '}
          {locale === 'ar'
            ? invoice.student.personProfile.nameAr
            : invoice.student.personProfile.nameEn}
        </p>
        <p>
          <strong>{labels.fields.academicYear}:</strong> {invoice.academicYear.name}
        </p>
        <p>
          <strong>{labels.fields.dueDate}:</strong> {invoice.dueDate.toISOString().slice(0, 10)}
        </p>
        <p>
          <strong>{labels.fields.status}:</strong>{' '}
          {labels.statuses[invoice.status as keyof typeof labels.statuses] ?? invoice.status}
        </p>
      </section>
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-ink/20 text-start">
            <th className="py-2 text-start">{labels.fields.description}</th>
            <th className="py-2 text-end">{labels.fields.amount}</th>
            <th className="py-2 text-end">{labels.fields.discount}</th>
            <th className="py-2 text-end">{labels.fields.total}</th>
          </tr>
        </thead>
        <tbody>
          {invoice.lines.map((line) => (
            <tr key={line.id} className="border-b border-ink/5">
              <td className="py-2">{locale === 'ar' ? line.descriptionAr : line.descriptionEn}</td>
              <td className="py-2 text-end font-mono">
                {formatMoney(line.amountMinor, precision)}
              </td>
              <td className="py-2 text-end font-mono">
                {formatMoney(line.discountMinor, precision)}
              </td>
              <td className="py-2 text-end font-mono">
                {formatMoney(line.netAmountMinor, precision)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <section className="ms-auto max-w-xs space-y-1 text-sm">
        <p className="flex justify-between">
          <span>{labels.fields.total}</span>
          <span className="font-mono">
            {formatMoney(invoice.totalMinor, precision)} {invoice.currencyCode}
          </span>
        </p>
        <p className="flex justify-between">
          <span>{labels.fields.paid}</span>
          <span className="font-mono">{formatMoney(invoice.paidMinor, precision)}</span>
        </p>
        <p className="flex justify-between">
          <span>{labels.fields.adjustment}</span>
          <span className="font-mono">{formatMoney(invoice.adjustmentMinor, precision)}</span>
        </p>
        <p className="flex justify-between border-t border-ink/20 pt-1 font-semibold">
          <span>{labels.fields.balance}</span>
          <span className="font-mono">
            {formatMoney(invoice.balanceMinor, precision)} {invoice.currencyCode}
          </span>
        </p>
      </section>
      <footer className="border-t border-ink/20 pt-3 text-xs text-ink/60">
        <p>{labels.print.reprintNote}</p>
        <p>
          {labels.print.issuedBy}: {invoice.issuedBy ?? '—'}
        </p>
      </footer>
    </article>
  );
}
