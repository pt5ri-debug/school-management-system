import { LIBRARY_PERMISSIONS } from '@/lib/library/constants';
import { requireLibraryPage } from '@/lib/library/page-auth';
import { getLibraryPageOptions } from '@/lib/library/page-options';
import { getLibrarySettings } from '@/lib/library/settings';
import { first } from '@/lib/library/page-utils';
import { LibraryActionForm } from '@/components/library/library-client';
import {
  LibraryHeader,
  LibraryPageHeader,
  LibraryTable,
  StatusPill,
} from '@/components/library/library-ui';

export const dynamic = 'force-dynamic';

export default async function LibrarySettingsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const auth = await requireLibraryPage(params, [LIBRARY_PERMISSIONS.settingsManage]);
  if (!auth.allowed)
    return (
      <p className="p-6 text-sm text-rose-700">
        {auth.dictionary.admin.library.messages.forbidden}
      </p>
    );
  const { locale, context, dictionary, csrfToken } = auth;
  const t = dictionary.admin.library;
  const query = await searchParams;
  const options = await getLibraryPageOptions(context);
  const branchId = first(query.branchId) ?? options.branches[0]?.id;
  if (!branchId) return <p className="p-6 text-sm text-slate-600">{t.messages.selectBranch}</p>;
  const settings = await getLibrarySettings(context, branchId);
  const currencies = options.currencies.map((row) => ({
    value: row.currencyCode,
    label: `${row.currencyCode} — ${locale === 'ar' ? row.currency.nameAr : row.currency.nameEn}`,
  }));

  return (
    <section className="space-y-6">
      <LibraryHeader locale={locale} dictionary={dictionary} context={context} active="settings" />
      <LibraryPageHeader title={t.settingsTitle} subtitle={t.settingsSubtitle} />
      <form method="get" className="flex items-end gap-2">
        <label className="text-xs font-medium text-slate-600">
          {t.labels.branch}
          <select
            name="branchId"
            defaultValue={branchId}
            className="mt-1 block rounded-md border border-slate-300 px-3 py-2 text-sm"
          >
            {options.branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {locale === 'ar' ? branch.nameAr : branch.nameEn}
              </option>
            ))}
          </select>
        </label>
        <button className="rounded-md bg-slate-900 px-3 py-2 text-sm font-semibold text-white">
          {t.actions.search}
        </button>
      </form>
      {settings ? (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 text-sm">
          <StatusPill
            label={settings.isActive ? t.labels.active : t.labels.inactive}
            tone={settings.isActive ? 'green' : 'slate'}
          />
          <span className="font-semibold text-slate-900">{settings.code}</span>
          <span>{locale === 'ar' ? settings.nameAr : settings.nameEn}</span>
          <span className="text-slate-500">
            {settings.openingHours.length} {t.labels.openingHours}
          </span>
        </div>
      ) : null}
      <LibraryActionForm
        endpoint="/api/v1/admin/library/settings"
        csrfToken={csrfToken ?? ''}
        submitLabel={t.actions.save}
        successMessage={t.messages.saved}
        hidden={{ branchId }}
        columns={3}
        fields={[
          {
            name: 'code',
            label: t.labels.code,
            required: true,
            defaultValue: settings?.code ?? 'MAIN',
          },
          {
            name: 'nameEn',
            label: t.labels.nameEn,
            required: true,
            defaultValue: settings?.nameEn ?? 'Main library',
          },
          {
            name: 'nameAr',
            label: t.labels.nameAr,
            required: true,
            defaultValue: settings?.nameAr ?? 'المكتبة الرئيسية',
          },
          {
            name: 'locationEn',
            label: t.labels.locationEn,
            defaultValue: settings?.locationEn ?? '',
          },
          {
            name: 'locationAr',
            label: t.labels.locationAr,
            defaultValue: settings?.locationAr ?? '',
          },
          {
            name: 'chargeCurrencyCode',
            label: t.labels.chargeCurrencyCode,
            type: 'select',
            defaultValue: settings?.chargeCurrencyCode ?? '',
            options: currencies,
          },
          {
            name: 'maxBorrowingLimit',
            label: t.labels.maxBorrowingLimit,
            type: 'number',
            required: true,
            defaultValue: settings?.maxBorrowingLimit ?? 5,
          },
          {
            name: 'defaultLoanDays',
            label: t.labels.defaultLoanDays,
            type: 'number',
            required: true,
            defaultValue: settings?.defaultLoanDays ?? 14,
          },
          {
            name: 'maxRenewals',
            label: t.labels.maxRenewals,
            type: 'number',
            required: true,
            defaultValue: settings?.maxRenewals ?? 2,
          },
          {
            name: 'renewalDays',
            label: t.labels.renewalDays,
            type: 'number',
            required: true,
            defaultValue: settings?.renewalDays ?? 7,
          },
          {
            name: 'reservationHoldDays',
            label: t.labels.reservationHoldDays,
            type: 'number',
            required: true,
            defaultValue: settings?.reservationHoldDays ?? 3,
          },
          {
            name: 'maxActiveReservations',
            label: t.labels.maxActiveReservations,
            type: 'number',
            required: true,
            defaultValue: settings?.maxActiveReservations ?? 3,
          },
          {
            name: 'overdueGraceDays',
            label: t.labels.overdueGraceDays,
            type: 'number',
            required: true,
            defaultValue: settings?.overdueGraceDays ?? 0,
          },
          {
            name: 'overdueFinePerDayMinor',
            label: t.labels.overdueFinePerDayMinor,
            type: 'number',
            required: true,
            defaultValue: settings?.overdueFinePerDayMinor ?? 0,
          },
          {
            name: 'lostChargeMinor',
            label: t.labels.lostChargeMinor,
            type: 'number',
            defaultValue: settings?.lostChargeMinor ?? '',
          },
          {
            name: 'damagedChargeMinor',
            label: t.labels.damagedChargeMinor,
            type: 'number',
            defaultValue: settings?.damagedChargeMinor ?? '',
          },
          {
            name: 'replacementChargeMinor',
            label: t.labels.replacementChargeMinor,
            type: 'number',
            defaultValue: settings?.replacementChargeMinor ?? '',
          },
          {
            name: 'openingDays',
            label: `${t.labels.openingHours} (0-6)`,
            defaultValue: '0,1,2,3,4',
            help: '0=Sunday … 6=Saturday',
          },
          { name: 'opensAt', label: t.labels.opensAt, defaultValue: '08:00' },
          { name: 'closesAt', label: t.labels.closesAt, defaultValue: '14:00' },
          {
            name: 'notes',
            label: t.labels.notes,
            type: 'textarea',
            defaultValue: settings?.notes ?? '',
          },
          {
            name: 'allowStudents',
            label: t.labels.allowStudents,
            type: 'checkbox',
            defaultValue: settings?.allowStudents ?? true,
          },
          {
            name: 'allowStaff',
            label: t.labels.allowStaff,
            type: 'checkbox',
            defaultValue: settings?.allowStaff ?? true,
          },
          {
            name: 'allowOther',
            label: t.labels.allowOther,
            type: 'checkbox',
            defaultValue: settings?.allowOther ?? false,
          },
          {
            name: 'requireActiveEnrollment',
            label: t.labels.requireActiveEnrollment,
            type: 'checkbox',
            defaultValue: settings?.requireActiveEnrollment ?? true,
          },
          {
            name: 'allowReservations',
            label: t.labels.allowReservations,
            type: 'checkbox',
            defaultValue: settings?.allowReservations ?? true,
          },
          {
            name: 'blockOnOverdue',
            label: t.labels.blockOnOverdue,
            type: 'checkbox',
            defaultValue: settings?.blockOnOverdue ?? true,
          },
          {
            name: 'blockOnLost',
            label: t.labels.blockOnLost,
            type: 'checkbox',
            defaultValue: settings?.blockOnLost ?? true,
          },
          {
            name: 'blockOnOpenIncident',
            label: t.labels.blockOnOpenIncident,
            type: 'checkbox',
            defaultValue: settings?.blockOnOpenIncident ?? true,
          },
          {
            name: 'autoChargeOverdue',
            label: t.labels.autoChargeOverdue,
            type: 'checkbox',
            defaultValue: settings?.autoChargeOverdue ?? false,
          },
          {
            name: 'autoChargeLost',
            label: t.labels.autoChargeLost,
            type: 'checkbox',
            defaultValue: settings?.autoChargeLost ?? false,
          },
          {
            name: 'autoChargeDamaged',
            label: t.labels.autoChargeDamaged,
            type: 'checkbox',
            defaultValue: settings?.autoChargeDamaged ?? false,
          },
          {
            name: 'requireChargeApproval',
            label: t.labels.requireChargeApproval,
            type: 'checkbox',
            defaultValue: settings?.requireChargeApproval ?? true,
          },
        ]}
      />
      {settings?.openingHours.length ? (
        <LibraryTable
          columns={[t.labels.day, t.labels.opensAt, t.labels.closesAt]}
          rows={settings.openingHours.map((hour) => [
            String(hour.dayOfWeek),
            hour.isClosed ? t.labels.closed : hour.opensAt,
            hour.isClosed ? '—' : hour.closesAt,
          ])}
          empty={t.messages.noData}
        />
      ) : null}
    </section>
  );
}
