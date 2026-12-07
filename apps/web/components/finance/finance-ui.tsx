import Link from 'next/link';
import type { Locale } from '@sms/i18n';
import { formatMoney } from '@/lib/finance/money';

export function FinanceHeader({
  title,
  subtitle,
  locale,
  labels,
}: {
  title: string;
  subtitle: string;
  locale: Locale;
  labels: { nav: Record<string, string> };
}) {
  const links = [
    ['', labels.nav.overview],
    ['settings', labels.nav.settings],
    ['fee-categories', labels.nav.feeCategories],
    ['fee-items', labels.nav.feeItems],
    ['payment-methods', labels.nav.paymentMethods],
    ['fee-structures', labels.nav.feeStructures],
    ['invoices', labels.nav.invoices],
    ['payments', labels.nav.payments],
    ['discounts', labels.nav.discounts],
    ['refunds', labels.nav.refunds],
    ['adjustments', labels.nav.adjustments],
    ['cashier', labels.nav.cashier],
    ['reports', labels.nav.reports],
    ['account', labels.nav.account],
  ] as const;
  return (
    <div className="mb-6 space-y-4">
      <div>
        <h2 className="text-2xl font-semibold text-ink">{title}</h2>
        <p className="mt-1 max-w-3xl text-sm text-ink/70">{subtitle}</p>
      </div>
      <nav className="flex flex-wrap gap-2" aria-label={title}>
        {links.map(([path, label]) => (
          <Link
            key={path || 'overview'}
            href={`/${locale}/admin/finance${path ? `/${path}` : ''}`}
            className="rounded-lg border border-ink/10 bg-white/60 px-3 py-1.5 text-sm text-ink/75 transition hover:border-brand/30 hover:text-brand"
          >
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

export function FinanceForbidden({ message }: { message: string }) {
  return (
    <div className="rounded-2xl border border-amber-300 bg-amber-50 p-6 text-sm text-amber-900">
      {message}
    </div>
  );
}

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const tone =
    status === 'PAID' || status === 'APPROVED' || status === 'EXECUTED' || status === 'REVIEWED'
      ? 'bg-emerald-100 text-emerald-800'
      : status === 'CANCELLED' || status === 'REJECTED' || status === 'REVERSED'
        ? 'bg-red-100 text-red-800'
        : status === 'OVERDUE'
          ? 'bg-amber-100 text-amber-900'
          : 'bg-slate-100 text-slate-700';
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${tone}`}>
      {label ?? status}
    </span>
  );
}

export function Money({
  minor,
  currencyCode,
  precision,
}: {
  minor: number;
  currencyCode: string;
  precision: number;
}) {
  return (
    <span dir="ltr" className="whitespace-nowrap tabular-nums">
      {formatMoney(minor, precision)} {currencyCode}
    </span>
  );
}

export function EmptyState({ message }: { message: string }) {
  return (
    <p className="rounded-xl border border-dashed border-ink/15 p-6 text-sm text-ink/60">
      {message}
    </p>
  );
}
