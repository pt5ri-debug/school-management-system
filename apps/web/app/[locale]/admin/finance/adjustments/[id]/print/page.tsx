import { prisma } from '@/lib/db';
import { withSqliteRetry } from '@/lib/sqlite-retry';
import { requireFinancePage } from '@/lib/finance/page-auth';
import { FinanceForbidden } from '@/components/finance/finance-ui';
import { formatMoney } from '@/lib/finance/money';

export const dynamic = 'force-dynamic';

export default async function AdjustmentPrintPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const page = await requireFinancePage(params, ['finance.adjustment.view']);
  if (!page.allowed)
    return <FinanceForbidden message={page.dictionary.admin.finance.messages.forbidden} />;
  const { locale, context, dictionary } = page;
  const labels = dictionary.admin.finance;
  const { id } = await params;
  const adjustment = await withSqliteRetry(() =>
    prisma.invoiceAdjustment.findFirst({
      where: { id, organizationId: context.user.organizationId },
      include: { invoice: true, student: { include: { personProfile: true } }, branch: true },
    }),
  );
  if (!adjustment) return <p className="p-8 text-sm">{labels.messages.noData}</p>;
  return (
    <article className="mx-auto max-w-3xl space-y-6 bg-white p-8 print:p-0">
      <header className="flex items-start justify-between border-b border-ink/20 pb-4">
        <div>
          <h1 className="text-2xl font-semibold">{labels.print.creditNote}</h1>
          <p className="text-sm text-ink/60">
            {adjustment.branch.nameEn} — {adjustment.branch.nameAr}
          </p>
        </div>
        <div className="text-end text-sm">
          <p className="font-mono">{adjustment.invoice.invoiceNumber}</p>
          <p>{adjustment.createdAt.toISOString().slice(0, 10)}</p>
        </div>
      </header>
      <section className="grid gap-2 text-sm sm:grid-cols-2">
        <p>
          <strong>{labels.print.student}:</strong>{' '}
          {locale === 'ar'
            ? adjustment.student.personProfile.nameAr
            : adjustment.student.personProfile.nameEn}
        </p>
        <p>
          <strong>{labels.fields.type}:</strong> {adjustment.type}
        </p>
        <p>
          <strong>{labels.fields.amount}:</strong>{' '}
          <span className="font-mono">
            {formatMoney(adjustment.amountMinor, 2)} {adjustment.currencyCode}
          </span>
        </p>
        <p>
          <strong>{labels.fields.status}:</strong>{' '}
          {labels.statuses[adjustment.status as keyof typeof labels.statuses] ?? adjustment.status}
        </p>
        <p className="sm:col-span-2">
          <strong>{labels.fields.reason}:</strong> {adjustment.reason}
        </p>
      </section>
      <footer className="border-t border-ink/20 pt-3 text-xs text-ink/60">
        {labels.print.reprintNote}
      </footer>
    </article>
  );
}
