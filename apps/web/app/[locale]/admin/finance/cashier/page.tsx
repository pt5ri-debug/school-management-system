import { listCashierSessions } from '@/lib/finance/cashier';
import { getFinanceOptions, branchOptions, currencyOptions } from '@/lib/finance/page-options';
import { requireFinancePage } from '@/lib/finance/page-auth';
import { FinanceForm } from '@/components/finance/finance-client';
import {
  EmptyState,
  FinanceForbidden,
  FinanceHeader,
  Money,
  StatusBadge,
} from '@/components/finance/finance-ui';

export const dynamic = 'force-dynamic';

export default async function CashierPage({ params }: { params: Promise<{ locale: string }> }) {
  const page = await requireFinancePage(params, [
    'finance.cashier.manage',
    'finance.dashboard.view',
  ]);
  if (!page.allowed)
    return <FinanceForbidden message={page.dictionary.admin.finance.messages.forbidden} />;
  const { locale, context, dictionary, csrfToken } = page;
  const labels = dictionary.admin.finance;
  const [sessions, options] = await Promise.all([
    listCashierSessions(context, { pageSize: 100 }),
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
        title={labels.nav.cashier}
        subtitle={labels.overview.cashierText}
        locale={locale}
        labels={labels}
      />
      <section className="mb-8 rounded-2xl border border-ink/10 bg-white p-5">
        <h3 className="mb-4 text-lg font-semibold">{labels.actions.openSession}</h3>
        <FinanceForm
          endpoint="/api/v1/admin/finance/cashier"
          csrfToken={csrfToken}
          successMessage={labels.messages.saved}
          errorMessage={labels.messages.actionFailed}
          submitLabel={labels.actions.openSession}
          fields={[
            {
              name: 'branchId',
              label: labels.fields.branch,
              type: 'select',
              required: true,
              options: branchOptions(options, locale),
            },
            {
              name: 'currencyCode',
              label: labels.fields.currency,
              type: 'select',
              required: true,
              options: currencyOptions(options),
            },
            {
              name: 'openingBalanceMinor',
              label: labels.fields.openingBalance,
              type: 'number',
              required: true,
              defaultValue: '0',
            },
          ]}
        />
      </section>
      {sessions.items.length === 0 ? (
        <EmptyState message={labels.messages.noData} />
      ) : (
        <div className="space-y-3">
          {sessions.items.map((session) => (
            <section key={session.id} className="rounded-2xl border border-ink/10 bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <strong>{locale === 'ar' ? session.branchNameAr : session.branchNameEn}</strong> —{' '}
                  <span className="font-mono text-xs">{session.id.slice(0, 8)}</span>
                </div>
                <StatusBadge
                  status={session.status}
                  label={
                    labels.statuses[session.status as keyof typeof labels.statuses] ??
                    session.status
                  }
                />
              </div>
              <p className="mt-2 text-sm text-ink/70">
                {labels.fields.openingBalance}:{' '}
                <Money
                  minor={session.openingBalanceMinor}
                  currencyCode={session.currencyCode}
                  precision={precision.get(session.currencyCode) ?? 2}
                />
                {' · '}
                {labels.fields.expectedCash}:{' '}
                {session.expectedCashMinor === null ? (
                  '—'
                ) : (
                  <Money
                    minor={session.expectedCashMinor}
                    currencyCode={session.currencyCode}
                    precision={precision.get(session.currencyCode) ?? 2}
                  />
                )}
                {' · '}
                {labels.fields.countedCash}:{' '}
                {session.countedCashMinor === null ? (
                  '—'
                ) : (
                  <Money
                    minor={session.countedCashMinor}
                    currencyCode={session.currencyCode}
                    precision={precision.get(session.currencyCode) ?? 2}
                  />
                )}
                {' · '}
                {labels.fields.difference}:{' '}
                {session.differenceMinor === null ? (
                  '—'
                ) : (
                  <Money
                    minor={session.differenceMinor}
                    currencyCode={session.currencyCode}
                    precision={precision.get(session.currencyCode) ?? 2}
                  />
                )}
              </p>
              {session.status === 'OPEN' ? (
                <div className="mt-4">
                  <FinanceForm
                    endpoint={`/api/v1/admin/finance/cashier/${session.id}`}
                    csrfToken={csrfToken}
                    successMessage={labels.messages.saved}
                    errorMessage={labels.messages.actionFailed}
                    submitLabel={labels.actions.closeSession}
                    compact
                    fields={[
                      { name: 'action', type: 'hidden', label: '', defaultValue: 'CLOSE' },
                      {
                        name: 'countedCashMinor',
                        label: labels.fields.countedCash,
                        type: 'number',
                        required: true,
                      },
                      { name: 'notes', label: labels.fields.notes, type: 'textarea' },
                    ]}
                  />
                </div>
              ) : session.status === 'CLOSED' ? (
                <div className="mt-4">
                  <FinanceForm
                    endpoint={`/api/v1/admin/finance/cashier/${session.id}`}
                    csrfToken={csrfToken}
                    successMessage={labels.messages.saved}
                    errorMessage={labels.messages.actionFailed}
                    submitLabel={labels.actions.review}
                    compact
                    fields={[
                      { name: 'action', type: 'hidden', label: '', defaultValue: 'REVIEW' },
                      { name: 'notes', label: labels.fields.notes, type: 'textarea' },
                    ]}
                  />
                </div>
              ) : null}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
