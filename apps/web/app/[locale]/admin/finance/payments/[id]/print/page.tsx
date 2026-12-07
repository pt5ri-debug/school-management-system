import { getPayment } from '@/lib/finance/payments';
import { requireFinancePage } from '@/lib/finance/page-auth';
import { FinanceForbidden } from '@/components/finance/finance-ui';
import { formatMoney } from '@/lib/finance/money';

export const dynamic = 'force-dynamic';

export default async function PaymentPrintPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const page = await requireFinancePage(params, ['finance.payment.view']);
  if (!page.allowed)
    return <FinanceForbidden message={page.dictionary.admin.finance.messages.forbidden} />;
  const { locale, context, dictionary } = page;
  const labels = dictionary.admin.finance;
  const { id } = await params;
  const payment = await getPayment(context, id);
  return (
    <article className="mx-auto max-w-3xl space-y-6 bg-white p-8 print:p-0">
      <header className="flex items-start justify-between border-b border-ink/20 pb-4">
        <div>
          <h1 className="text-2xl font-semibold">{labels.print.receipt}</h1>
          <p className="text-sm text-ink/60">
            {payment.branch.nameEn} — {payment.branch.nameAr}
          </p>
        </div>
        <div className="text-end text-sm">
          <p className="font-mono">{payment.receiptNumber}</p>
          <p>{payment.paymentDate.toISOString().slice(0, 10)}</p>
        </div>
      </header>
      <section className="grid gap-2 text-sm sm:grid-cols-2">
        <p>
          <strong>{labels.print.student}:</strong>{' '}
          {locale === 'ar'
            ? payment.student.personProfile.nameAr
            : payment.student.personProfile.nameEn}
        </p>
        <p>
          <strong>{labels.fields.paymentMethod}:</strong>{' '}
          {locale === 'ar' ? payment.paymentMethod.nameAr : payment.paymentMethod.nameEn}
        </p>
        <p>
          <strong>{labels.fields.amount}:</strong>{' '}
          <span className="font-mono">
            {formatMoney(payment.amountMinor, 2)} {payment.currencyCode}
          </span>
        </p>
        <p>
          <strong>{labels.fields.status}:</strong>{' '}
          {labels.statuses[payment.status as keyof typeof labels.statuses] ?? payment.status}
        </p>
      </section>
      {payment.allocations.length > 0 ? (
        <section className="text-sm">
          <h2 className="font-semibold">{labels.fields.allocations}</h2>
          <ul className="mt-2 space-y-1">
            {payment.allocations.map((allocation) => (
              <li key={allocation.id} className="flex justify-between border-b border-ink/5 py-1">
                <span className="font-mono">{allocation.invoice.invoiceNumber}</span>
                <span className="font-mono">
                  {formatMoney(allocation.amountMinor, 2)} {payment.currencyCode}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <footer className="border-t border-ink/20 pt-3 text-xs text-ink/60">
        <p>{labels.print.reprintNote}</p>
        <p>
          {labels.print.issuedBy}: {payment.cashierId ?? '—'}
        </p>
      </footer>
    </article>
  );
}
