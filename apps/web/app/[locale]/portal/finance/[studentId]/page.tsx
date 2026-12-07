import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { getLinkedStudentFinancialAccount } from '@/lib/finance/accounts';
import { hasPermission } from '@/lib/security/authorization';
import { getServerSession } from '@/lib/security/server-context';
import { formatMoney } from '@/lib/finance/money';

export const dynamic = 'force-dynamic';

export default async function PortalStudentFinancePage({
  params,
}: {
  params: Promise<{ locale: string; studentId: string }>;
}) {
  const { locale, studentId } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) redirect(`/${locale}/login`);
  const dictionary = getDictionary(locale);
  if (!hasPermission(context, 'finance.portal.view')) {
    return (
      <p className="mx-auto max-w-3xl px-4 py-10 text-sm text-amber-900">
        {dictionary.admin.finance.messages.forbidden}
      </p>
    );
  }
  const account = await getLinkedStudentFinancialAccount(context, studentId);
  return (
    <section className="mx-auto max-w-3xl space-y-6 px-4 py-10">
      <header>
        <Link href={`/${locale}/portal/finance`} className="text-sm text-brand underline">
          {dictionary.admin.finance.nav.account}
        </Link>
        <h1 className="mt-2 text-2xl font-semibold text-ink">
          {locale === 'ar' ? account.student.nameAr : account.student.nameEn}
        </h1>
        <p className="text-sm text-ink/60">
          {account.student.studentNumber} —{' '}
          {locale === 'ar' ? account.student.branchNameAr : account.student.branchNameEn}
        </p>
      </header>
      <dl className="grid gap-3 sm:grid-cols-3">
        {Object.entries(account.summary).map(([key, value]) => (
          <div key={key} className="rounded-xl border border-ink/10 bg-white p-3">
            <dt className="text-xs uppercase text-ink/50">{key}</dt>
            <dd className="mt-1 font-mono tabular-nums">{String(value)}</dd>
          </div>
        ))}
      </dl>
      <section className="rounded-2xl border border-ink/10 bg-white p-5">
        <h2 className="mb-3 font-semibold">{dictionary.admin.finance.nav.invoices}</h2>
        {account.invoices.length === 0 ? (
          <p className="text-sm text-ink/60">{dictionary.admin.finance.messages.noData}</p>
        ) : (
          <ul className="space-y-2">
            {account.invoices.map((invoice) => (
              <li
                key={invoice.id}
                className="flex flex-wrap justify-between gap-2 border-b border-ink/5 py-2 text-sm"
              >
                <span className="font-mono">{invoice.invoiceNumber}</span>
                <span>
                  {dictionary.admin.finance.statuses[
                    invoice.status as keyof typeof dictionary.admin.finance.statuses
                  ] ?? invoice.status}
                </span>
                <span className="font-mono">
                  {formatMoney(invoice.balanceMinor, 2)} {invoice.currencyCode}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="rounded-2xl border border-ink/10 bg-white p-5">
        <h2 className="mb-3 font-semibold">{dictionary.admin.finance.nav.payments}</h2>
        {account.payments.length === 0 ? (
          <p className="text-sm text-ink/60">{dictionary.admin.finance.messages.noData}</p>
        ) : (
          <ul className="space-y-2">
            {account.payments.map((payment) => (
              <li
                key={payment.id}
                className="flex flex-wrap justify-between gap-2 border-b border-ink/5 py-2 text-sm"
              >
                <span className="font-mono">{payment.receiptNumber}</span>
                <span>
                  {dictionary.admin.finance.statuses[
                    payment.status as keyof typeof dictionary.admin.finance.statuses
                  ] ?? payment.status}
                </span>
                <span className="font-mono">
                  {formatMoney(payment.amountMinor, 2)} {payment.currencyCode}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  );
}
