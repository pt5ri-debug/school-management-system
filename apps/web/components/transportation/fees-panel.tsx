'use client';

import type { Dictionary } from '@sms/i18n';
import type { TransportationPageOptions } from '@/lib/transportation/page-options';
import {
  ActionButton,
  ActionForm,
  Panel,
  PromptActionButton,
  Table,
  labelName,
  money,
  studentName,
} from './transportation-admin';

export function FeesPanel({
  locale,
  t,
  options,
  csrfToken,
  canManage,
}: {
  locale: 'en' | 'ar';
  t: Dictionary['admin']['transportation'];
  options: TransportationPageOptions;
  csrfToken: string;
  canManage: boolean;
}) {
  const branchOptions = options.branches.map((branch) => ({
    value: branch.id,
    label: labelName(branch, locale),
  }));
  const yearOptions = options.years.map((year) => ({ value: year.id, label: year.name }));
  const routeOptions = options.routes.map((route) => ({
    value: route.id,
    label: `${route.code} — ${route.nameEn}`,
  }));
  const subscriptionOptions = options.subscriptions.map((subscription) => ({
    value: subscription.id,
    label: `${studentName(subscription.student, locale)} — ${subscription.route.code}`,
  }));
  const currencyOptions = options.currencies.map((currency) => ({
    value: currency.currencyCode,
    label: `${currency.currency.code} — ${locale === 'ar' ? currency.currency.nameAr : currency.currency.nameEn}`,
  }));
  return (
    <Panel title={t.fees.title} subtitle={t.fees.subtitle}>
      <h3 className="text-sm font-semibold text-slate-800">{t.fees.feeRules}</h3>
      <Table
        headers={[
          t.common.branch,
          t.common.academicYear,
          t.subscriptions.route,
          t.subscriptions.period,
          t.fees.billingCycle,
          t.fees.amountMinor,
          t.fees.currency,
          t.common.status,
        ]}
        rows={options.feeRules.map((rule) => [
          labelName(rule.branch, locale),
          rule.academicYear.name,
          rule.route?.code ?? t.common.all,
          rule.servicePeriod,
          rule.billingCycle,
          rule.amountMinor,
          rule.currencyCode,
          rule.isActive ? t.common.active : t.common.inactive,
        ])}
        empty={t.common.noRecords}
      />
      {canManage ? (
        <ActionForm
          endpoint="/api/v1/admin/transportation/fees/rules"
          csrfToken={csrfToken}
          submitLabel={t.fees.addRule}
          successMessage={t.fees.ruleSaved}
          fields={[
            {
              name: 'branchId',
              label: t.common.branch,
              type: 'select',
              required: true,
              options: branchOptions,
            },
            {
              name: 'academicYearId',
              label: t.common.academicYear,
              type: 'select',
              required: true,
              options: yearOptions,
            },
            {
              name: 'routeId',
              label: t.fees.routeOptional,
              type: 'select',
              options: routeOptions,
              emptyAsNull: true,
            },
            {
              name: 'servicePeriod',
              label: t.subscriptions.period,
              type: 'select',
              required: true,
              defaultValue: 'BOTH',
              options: ['MORNING', 'AFTERNOON', 'BOTH'].map((value) => ({ value, label: value })),
            },
            {
              name: 'billingCycle',
              label: t.fees.billingCycle,
              type: 'select',
              required: true,
              options: ['MONTHLY', 'TERM', 'ANNUAL', 'ONE_TIME'].map((value) => ({
                value,
                label: value,
              })),
            },
            { name: 'amountMinor', label: t.fees.amountMinor, type: 'number', required: true },
            {
              name: 'currencyCode',
              label: t.fees.currency,
              type: 'select',
              required: true,
              options: currencyOptions,
            },
            { name: 'descriptionEn', label: t.fees.descriptionEn, emptyAsNull: true },
            { name: 'descriptionAr', label: t.fees.descriptionAr, emptyAsNull: true },
            { name: 'effectiveFrom', label: t.fees.effectiveFrom, type: 'date', emptyAsNull: true },
            { name: 'effectiveTo', label: t.fees.effectiveTo, type: 'date', emptyAsNull: true },
            { name: 'isActive', label: t.common.active, type: 'checkbox', defaultValue: true },
          ]}
        />
      ) : null}
      <h3 className="text-sm font-semibold text-slate-800">{t.fees.charges}</h3>
      <Table
        headers={[
          t.subscriptions.student,
          t.subscriptions.route,
          t.fees.periodKey,
          t.fees.billingCycle,
          t.fees.amountMinor,
          t.fees.currency,
          t.common.status,
          t.fees.invoice,
          t.common.actions,
        ]}
        rows={options.charges.map((charge) => [
          studentName(charge.subscription.student, locale),
          charge.subscription.route.code,
          charge.periodKey,
          charge.billingCycle,
          money(charge.amountMinor, charge.currencyCode),
          charge.currencyCode,
          charge.status,
          charge.invoice?.invoiceNumber ?? '—',
          <span key="actions" className="flex flex-wrap gap-1">
            {canManage && charge.status === 'PENDING_APPROVAL' ? (
              <>
                <ActionButton
                  endpoint={`/api/v1/admin/transportation/fees/charges/${charge.id}/actions`}
                  label={t.fees.approveCharge}
                  csrfToken={csrfToken}
                  body={{ action: 'APPROVE' }}
                  tone="green"
                />
                <PromptActionButton
                  endpoint={`/api/v1/admin/transportation/fees/charges/${charge.id}/actions`}
                  label={t.fees.rejectCharge}
                  csrfToken={csrfToken}
                  action="REJECT"
                  promptLabel={t.common.reason}
                  tone="red"
                />
              </>
            ) : null}
          </span>,
        ])}
        empty={t.common.noRecords}
      />
      {canManage ? (
        <ActionForm
          endpoint="/api/v1/admin/transportation/fees/charges"
          csrfToken={csrfToken}
          submitLabel={t.fees.createCharge}
          successMessage={t.fees.chargeSaved}
          fields={[
            {
              name: 'subscriptionId',
              label: t.subscriptions.student,
              type: 'select',
              required: true,
              options: subscriptionOptions,
            },
            { name: 'periodKey', label: t.fees.periodKey, required: true },
            {
              name: 'billingCycle',
              label: t.fees.billingCycle,
              type: 'select',
              required: true,
              options: ['MONTHLY', 'TERM', 'ANNUAL', 'ONE_TIME'].map((value) => ({
                value,
                label: value,
              })),
            },
          ]}
        />
      ) : null}
    </Panel>
  );
}
