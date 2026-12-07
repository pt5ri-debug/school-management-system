import Link from 'next/link';
import { hasPermission } from '@/lib/security/authorization';
import { requireFinancePage } from '@/lib/finance/page-auth';
import { FinanceForbidden, FinanceHeader } from '@/components/finance/finance-ui';

export const dynamic = 'force-dynamic';

export default async function FinanceOverviewPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const page = await requireFinancePage(params, [
    'finance.dashboard.view',
    'finance.invoice.view',
    'finance.payment.view',
    'finance.report.view',
  ]);
  if (!page.allowed)
    return <FinanceForbidden message={page.dictionary.admin.finance.messages.forbidden} />;
  const { locale, context, dictionary } = page;
  const labels = dictionary.admin.finance;
  const cards = [
    {
      key: 'settings',
      title: labels.overview.settingsTitle,
      text: labels.overview.settingsText,
      href: 'settings',
      show: hasPermission(context, 'finance.settings.manage'),
    },
    {
      key: 'catalog',
      title: labels.overview.categoriesTitle,
      text: labels.overview.categoriesText,
      href: 'fee-categories',
      show: hasPermission(context, 'finance.fee_category.manage'),
    },
    {
      key: 'structures',
      title: labels.overview.structuresTitle,
      text: labels.overview.structuresText,
      href: 'fee-structures',
      show: hasPermission(context, 'finance.fee_structure.manage'),
    },
    {
      key: 'invoices',
      title: labels.overview.invoicesTitle,
      text: labels.overview.invoicesText,
      href: 'invoices',
      show: hasPermission(context, 'finance.invoice.view'),
    },
    {
      key: 'payments',
      title: labels.overview.paymentsTitle,
      text: labels.overview.paymentsText,
      href: 'payments',
      show: hasPermission(context, 'finance.payment.view'),
    },
    {
      key: 'discounts',
      title: labels.overview.discountsTitle,
      text: labels.overview.discountsText,
      href: 'discounts',
      show: hasPermission(context, 'finance.discount.view'),
    },
    {
      key: 'refunds',
      title: labels.overview.refundsTitle,
      text: labels.overview.refundsText,
      href: 'refunds',
      show: hasPermission(context, 'finance.refund.view'),
    },
    {
      key: 'cashier',
      title: labels.overview.cashierTitle,
      text: labels.overview.cashierText,
      href: 'cashier',
      show: hasPermission(context, 'finance.cashier.manage'),
    },
    {
      key: 'reports',
      title: labels.overview.reportsTitle,
      text: labels.overview.reportsText,
      href: 'reports',
      show: hasPermission(context, 'finance.report.view'),
    },
  ].filter((card) => card.show);
  return (
    <div>
      <FinanceHeader
        title={labels.title}
        subtitle={labels.subtitle}
        locale={locale}
        labels={labels}
      />
      <p className="mb-6 rounded-xl border border-ink/10 bg-white/60 p-4 text-sm text-ink/70">
        {labels.messages.localOnly}
      </p>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {cards.map((card) => (
          <Link
            key={card.key}
            href={`/${locale}/admin/finance/${card.href}`}
            className="rounded-2xl border border-ink/10 bg-white p-5 shadow-sm transition hover:border-brand/30"
          >
            <h3 className="font-semibold text-ink">{card.title}</h3>
            <p className="mt-2 text-sm text-ink/65">{card.text}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
