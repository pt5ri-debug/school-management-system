import { prisma } from '@/lib/db';
import { withSqliteRetry } from '@/lib/sqlite-retry';
import { requireFinancePage } from '@/lib/finance/page-auth';
import { FinanceForbidden } from '@/components/finance/finance-ui';
import { formatMoney } from '@/lib/finance/money';

export const dynamic = 'force-dynamic';

export default async function RefundPrintPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const page = await requireFinancePage(params, ['finance.refund.view']);
  if (!page.allowed)
    return <FinanceForbidden message={page.dictionary.admin.finance.messages.forbidden} />;
  const { locale, context, dictionary } = page;
  const labels = dictionary.admin.finance;
  const { id } = await params;
  const refund = await withSqliteRetry(() =>
    prisma.refund.findFirst({
      where: { id, organizationId: context.user.organizationId },
      include: {
        student: { include: { personProfile: true } },
        branch: true,
        payment: true,
        invoice: true,
        paymentMethod: true,
      },
    }),
  );
  if (!refund) return <p className="p-8 text-sm">{labels.messages.noData}</p>;
  return (
    <article className="mx-auto max-w-3xl space-y-6 bg-white p-8 print:p-0">
      <header className="flex items-start justify-between border-b border-ink/20 pb-4">
        <div>
          <h1 className="text-2xl font-semibold">{labels.print.refund}</h1>
          <p className="text-sm text-ink/60">
            {refund.branch.nameEn} — {refund.branch.nameAr}
          </p>
        </div>
        <div className="text-end text-sm">
          <p className="font-mono">{refund.refundNumber}</p>
          <p>{refund.createdAt.toISOString().slice(0, 10)}</p>
        </div>
      </header>
      <section className="grid gap-2 text-sm sm:grid-cols-2">
        <p>
          <strong>{labels.print.student}:</strong>{' '}
          {locale === 'ar'
            ? refund.student.personProfile.nameAr
            : refund.student.personProfile.nameEn}
        </p>
        <p>
          <strong>{labels.fields.amount}:</strong>{' '}
          <span className="font-mono">
            {formatMoney(refund.amountMinor, 2)} {refund.currencyCode}
          </span>
        </p>
        <p>
          <strong>{labels.fields.status}:</strong>{' '}
          {labels.statuses[refund.status as keyof typeof labels.statuses] ?? refund.status}
        </p>
        <p>
          <strong>{labels.fields.reason}:</strong> {refund.reason}
        </p>
        <p>
          <strong>{labels.fields.payment}:</strong> {refund.payment?.receiptNumber ?? '—'}
        </p>
        <p>
          <strong>{labels.fields.invoice}:</strong> {refund.invoice?.invoiceNumber ?? '—'}
        </p>
      </section>
      <footer className="border-t border-ink/20 pt-3 text-xs text-ink/60">
        {labels.messages.noClaim}
      </footer>
    </article>
  );
}
