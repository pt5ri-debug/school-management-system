'use client';

import { useState } from 'react';
import type { Dictionary } from '@sms/i18n';
import type { TransportationPageOptions } from '@/lib/transportation/page-options';
import { ActionForm, Panel, isoDate, labelName } from './transportation-admin';

export function SettingsPanel({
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
  const [branchId, setBranchId] = useState(options.branches[0]?.id ?? '');
  const [academicYearId, setAcademicYearId] = useState(options.years[0]?.id ?? '');
  const setting = options.settings.find(
    (row) => row.branchId === branchId && row.academicYearId === academicYearId,
  );
  const currencyOptions = options.currencies.map((currency) => ({
    value: currency.currencyCode,
    label: `${currency.currency.code} — ${locale === 'ar' ? currency.currency.nameAr : currency.currency.nameEn}`,
  }));

  return (
    <Panel title={t.settings.title} subtitle={t.settings.subtitle}>
      <div className="grid gap-3 md:grid-cols-2">
        <label className="text-sm">
          <span className="font-medium text-slate-700">{t.common.branch}</span>
          <select
            value={branchId}
            onChange={(event) => setBranchId(event.target.value)}
            className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2"
          >
            {options.branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {labelName(branch, locale)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="font-medium text-slate-700">{t.common.academicYear}</span>
          <select
            value={academicYearId}
            onChange={(event) => setAcademicYearId(event.target.value)}
            className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2"
          >
            {options.years.map((year) => (
              <option key={year.id} value={year.id}>
                {year.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      {canManage ? (
        <ActionForm
          key={`${branchId}-${academicYearId}`}
          endpoint="/api/v1/admin/transportation/settings"
          csrfToken={csrfToken}
          submitLabel={t.common.save}
          successMessage={t.settings.saved}
          hidden={{ branchId, academicYearId }}
          fields={[
            {
              name: 'isEnabled',
              label: t.settings.enabled,
              type: 'checkbox',
              defaultValue: setting?.isEnabled ?? true,
            },
            {
              name: 'serviceDays',
              label: t.settings.serviceDays,
              required: true,
              defaultValue: setting?.serviceDays ?? '0,1,2,3,4',
              help: t.settings.serviceDaysHint,
            },
            {
              name: 'morningEnabled',
              label: t.settings.morning,
              type: 'checkbox',
              defaultValue: setting?.morningEnabled ?? true,
            },
            {
              name: 'afternoonEnabled',
              label: t.settings.afternoon,
              type: 'checkbox',
              defaultValue: setting?.afternoonEnabled ?? true,
            },
            {
              name: 'morningStart',
              label: t.settings.morningStart,
              type: 'time',
              defaultValue: setting?.morningStart ?? '06:30',
            },
            {
              name: 'morningEnd',
              label: t.settings.morningEnd,
              type: 'time',
              defaultValue: setting?.morningEnd ?? '08:00',
            },
            {
              name: 'afternoonStart',
              label: t.settings.afternoonStart,
              type: 'time',
              defaultValue: setting?.afternoonStart ?? '13:30',
            },
            {
              name: 'afternoonEnd',
              label: t.settings.afternoonEnd,
              type: 'time',
              defaultValue: setting?.afternoonEnd ?? '15:00',
            },
            {
              name: 'maxPassengersPerVehicle',
              label: t.settings.maxPassengers,
              type: 'number',
              defaultValue: setting?.maxPassengersPerVehicle ?? 30,
              emptyAsNull: true,
            },
            {
              name: 'allowStudentSubscriptions',
              label: t.settings.allowSubscriptions,
              type: 'checkbox',
              defaultValue: setting?.allowStudentSubscriptions ?? true,
            },
            {
              name: 'requireActiveEnrollment',
              label: t.settings.requireEnrollment,
              type: 'checkbox',
              defaultValue: setting?.requireActiveEnrollment ?? true,
            },
            {
              name: 'requireApproval',
              label: t.settings.requireApproval,
              type: 'checkbox',
              defaultValue: setting?.requireApproval ?? true,
            },
            {
              name: 'allowRouteChanges',
              label: t.settings.allowRouteChanges,
              type: 'checkbox',
              defaultValue: setting?.allowRouteChanges ?? true,
            },
            {
              name: 'allowAuthorizedExceptions',
              label: t.settings.allowExceptions,
              type: 'checkbox',
              defaultValue: setting?.allowAuthorizedExceptions ?? false,
            },
            {
              name: 'cancellationNoticeDays',
              label: t.settings.cancellationNotice,
              type: 'number',
              defaultValue: setting?.cancellationNoticeDays ?? 1,
            },
            {
              name: 'suspensionMaxDays',
              label: t.settings.suspensionMax,
              type: 'number',
              defaultValue: setting?.suspensionMaxDays ?? 30,
              emptyAsNull: true,
            },
            {
              name: 'requireTripReconciliation',
              label: t.settings.requireReconciliation,
              type: 'checkbox',
              defaultValue: setting?.requireTripReconciliation ?? true,
            },
            {
              name: 'chargeCurrencyCode',
              label: t.settings.currency,
              type: 'select',
              defaultValue:
                setting?.chargeCurrencyCode ?? options.currencies[0]?.currencyCode ?? '',
              options: currencyOptions,
              emptyAsNull: true,
            },
            {
              name: 'notes',
              label: t.common.notes,
              type: 'textarea',
              defaultValue: setting?.notes ?? '',
              emptyAsNull: true,
            },
          ]}
        />
      ) : (
        <p className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
          {setting
            ? `${t.settings.enabled}: ${setting.isEnabled ? t.common.active : t.common.inactive}`
            : t.common.noRecords}
        </p>
      )}
      {setting ? (
        <p className="text-xs text-slate-500">
          {t.common.updated}: {isoDate(setting.updatedAt)}
        </p>
      ) : null}
    </Panel>
  );
}
