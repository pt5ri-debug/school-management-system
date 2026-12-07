import { getFinanceSettings } from '@/lib/finance/settings';
import {
  getFinanceOptions,
  branchOptions,
  currencyOptions,
  yearOptions,
} from '@/lib/finance/page-options';
import { requireFinancePage } from '@/lib/finance/page-auth';
import { FinanceForm } from '@/components/finance/finance-client';
import { FinanceForbidden, FinanceHeader } from '@/components/finance/finance-ui';

export const dynamic = 'force-dynamic';

export default async function FinanceSettingsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const page = await requireFinancePage(params, ['finance.settings.manage']);
  if (!page.allowed)
    return <FinanceForbidden message={page.dictionary.admin.finance.messages.forbidden} />;
  const { locale, context, dictionary, csrfToken } = page;
  const labels = dictionary.admin.finance;
  const [settings, options] = await Promise.all([
    getFinanceSettings(context),
    getFinanceOptions(context),
  ]);
  const config = settings.configuration;
  return (
    <div>
      <FinanceHeader
        title={labels.nav.settings}
        subtitle={labels.subtitle}
        locale={locale}
        labels={labels}
      />
      <section className="mb-8 rounded-2xl border border-ink/10 bg-white p-5">
        <h3 className="mb-4 text-lg font-semibold text-ink">{labels.overview.settingsTitle}</h3>
        <FinanceForm
          endpoint="/api/v1/admin/finance/settings"
          method="PATCH"
          csrfToken={csrfToken}
          successMessage={labels.messages.saved}
          errorMessage={labels.messages.actionFailed}
          submitLabel={labels.actions.save}
          fields={[
            {
              name: 'branchId',
              label: labels.fields.branch,
              type: 'select',
              required: true,
              defaultValue: config.branchId,
              options: branchOptions(options, locale),
            },
            {
              name: 'defaultCurrencyCode',
              label: labels.fields.defaultCurrency,
              type: 'select',
              required: true,
              defaultValue: config.defaultCurrencyCode,
              options: currencyOptions(options),
            },
            {
              name: 'allowAdvancePayments',
              label: labels.fields.allowAdvance,
              type: 'checkbox',
              defaultValue: String(config.allowAdvancePayments),
            },
            {
              name: 'allowCrossCurrencyAllocation',
              label: 'Allow cross-currency allocation (not implemented)',
              type: 'checkbox',
              defaultValue: String(config.allowCrossCurrencyAllocation),
            },
            {
              name: 'requireDiscountApproval',
              label: labels.fields.requireDiscount,
              type: 'checkbox',
              defaultValue: String(config.requireDiscountApproval),
            },
            {
              name: 'requireRefundApproval',
              label: labels.fields.requireRefund,
              type: 'checkbox',
              defaultValue: String(config.requireRefundApproval),
            },
            {
              name: 'requireReversalApproval',
              label: labels.fields.requireReversal,
              type: 'checkbox',
              defaultValue: String(config.requireReversalApproval),
            },
            {
              name: 'invoicePrefix',
              label: labels.fields.invoicePrefix,
              required: true,
              defaultValue: config.invoicePrefix,
            },
            {
              name: 'receiptPrefix',
              label: labels.fields.receiptPrefix,
              required: true,
              defaultValue: config.receiptPrefix,
            },
            {
              name: 'creditNotePrefix',
              label: labels.fields.creditNotePrefix,
              required: true,
              defaultValue: config.creditNotePrefix,
            },
            {
              name: 'refundPrefix',
              label: labels.fields.refundPrefix,
              required: true,
              defaultValue: config.refundPrefix,
            },
            {
              name: 'documentPadding',
              label: labels.fields.padding,
              type: 'number',
              required: true,
              defaultValue: String(config.documentPadding),
            },
          ]}
        />
      </section>
      <section className="rounded-2xl border border-ink/10 bg-white p-5">
        <h3 className="mb-4 text-lg font-semibold text-ink">{labels.fields.academicYear}</h3>
        <FinanceForm
          endpoint="/api/v1/admin/finance/academic-year-config"
          csrfToken={csrfToken}
          successMessage={labels.messages.saved}
          errorMessage={labels.messages.actionFailed}
          submitLabel={labels.actions.save}
          fields={[
            {
              name: 'branchId',
              label: labels.fields.branch,
              type: 'select',
              required: true,
              options: branchOptions(options, locale),
            },
            {
              name: 'academicYearId',
              label: labels.fields.academicYear,
              type: 'select',
              required: true,
              options: yearOptions(options),
            },
            {
              name: 'defaultCurrencyCode',
              label: labels.fields.defaultCurrency,
              type: 'select',
              required: true,
              defaultValue: config.defaultCurrencyCode,
              options: currencyOptions(options),
            },
            {
              name: 'invoiceDueDays',
              label: 'Invoice due days',
              type: 'number',
              required: true,
              defaultValue: '30',
            },
            {
              name: 'allowInstallments',
              label: 'Allow installments',
              type: 'checkbox',
              defaultValue: 'true',
            },
            { name: 'notes', label: labels.fields.notes, type: 'textarea' },
          ]}
        />
        {settings.academicYearConfigurations.length > 0 ? (
          <ul className="mt-5 space-y-2 text-sm text-ink/75">
            {settings.academicYearConfigurations.map((entry) => (
              <li key={entry.id} className="rounded-lg border border-ink/10 px-3 py-2">
                {entry.academicYearName} — {entry.defaultCurrencyCode} — {entry.invoiceDueDays} days
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </div>
  );
}
