import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { listBranches } from '@/lib/academic/service';
import { AttendanceForm } from '@/components/attendance/attendance-client';
import { getAttendanceSettings } from '@/lib/attendance/settings';
import { hasPermission } from '@/lib/security/authorization';
import { getServerCsrfToken, getServerSession } from '@/lib/security/server-context';

export const dynamic = 'force-dynamic';
type PageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? '') : (value ?? '');
}

export default async function AttendanceSettingsPage({ params, searchParams }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const dictionary = getDictionary(locale);
  const labels = dictionary.admin.attendance;
  if (!hasPermission(context, 'attendance.settings.manage')) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{labels.messages.forbidden}</p>
    );
  }
  const query = await searchParams;
  const branchId = first(query.branchId);
  const [branches, csrfToken] = await Promise.all([listBranches(context), getServerCsrfToken()]);
  const selectedBranchId = branchId || branches[0]?.id || '';
  const settings = selectedBranchId ? await getAttendanceSettings(context, selectedBranchId) : null;
  return (
    <div className="space-y-8">
      <header>
        <h2 className="text-2xl font-semibold text-ink">{labels.settingsTitle}</h2>
        <p className="mt-1 max-w-4xl text-sm text-ink/65">{labels.settingsSubtitle}</p>
        <p className="mt-2 max-w-4xl rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
          {labels.messages.periodUnavailable}
        </p>
      </header>

      <section className="rounded-2xl border border-ink/10 bg-card p-5">
        <form method="get" className="flex flex-wrap items-end gap-3">
          <label className="space-y-1 text-sm">
            <span className="font-medium text-ink">{labels.fields.branch}</span>
            <select
              name="branchId"
              defaultValue={selectedBranchId}
              className="rounded-lg border border-ink/15 bg-white px-3 py-2"
            >
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {locale === 'ar' ? branch.nameAr : branch.nameEn}
                </option>
              ))}
            </select>
          </label>
          <button className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white">
            {labels.actions.view}
          </button>
        </form>
      </section>

      {settings ? (
        <section className="rounded-2xl border border-ink/10 bg-card p-5">
          <AttendanceForm
            endpoint="/api/v1/admin/attendance/settings"
            method="PATCH"
            fields={[
              {
                name: 'branchId',
                label: labels.fields.branch,
                type: 'hidden',
                defaultValue: settings.branchId,
              },
              {
                name: 'mode',
                label: labels.fields.mode,
                type: 'select',
                defaultValue: 'DAILY',
                options: [{ value: 'DAILY', label: 'DAILY' }],
              },
              {
                name: 'schoolStartTime',
                label: labels.fields.schoolStartTime,
                type: 'time',
                defaultValue: settings.schoolStartTime,
              },
              {
                name: 'schoolEndTime',
                label: labels.fields.schoolEndTime,
                type: 'time',
                defaultValue: settings.schoolEndTime,
              },
              {
                name: 'lateThresholdMinutes',
                label: labels.fields.lateMinutes,
                type: 'number',
                defaultValue: String(settings.lateThresholdMinutes),
              },
              {
                name: 'earlyDepartureThresholdMinutes',
                label: labels.fields.earlyLeaveMinutes,
                type: 'number',
                defaultValue: String(settings.earlyDepartureThresholdMinutes),
              },
              {
                name: 'repeatedAbsenceThreshold',
                label: labels.fields.repeatedAbsenceThreshold,
                type: 'number',
                defaultValue: String(settings.repeatedAbsenceThreshold),
              },
              {
                name: 'consecutiveAbsenceThreshold',
                label: labels.fields.consecutiveAbsenceThreshold,
                type: 'number',
                defaultValue: String(settings.consecutiveAbsenceThreshold),
              },
              {
                name: 'requireCompleteRegister',
                label: labels.fields.requireCompleteRegister,
                type: 'checkbox',
                defaultValue: String(settings.requireCompleteRegister),
              },
              {
                name: 'allowReopen',
                label: labels.fields.allowReopen,
                type: 'checkbox',
                defaultValue: String(settings.allowReopen),
              },
              {
                name: 'notifyGuardiansOnAbsence',
                label: labels.fields.notifyAbsence,
                type: 'checkbox',
                defaultValue: String(settings.notifyGuardiansOnAbsence),
              },
              {
                name: 'notifyGuardiansOnLate',
                label: labels.fields.notifyLate,
                type: 'checkbox',
                defaultValue: String(settings.notifyGuardiansOnLate),
              },
              {
                name: 'notifyGuardiansOnEarlyLeave',
                label: labels.fields.notifyEarlyLeave,
                type: 'checkbox',
                defaultValue: String(settings.notifyGuardiansOnEarlyLeave),
              },
            ]}
            submitLabel={labels.actions.save}
            csrfToken={csrfToken}
            successMessage={labels.messages.saved}
            errorMessage={labels.messages.actionFailed}
          />
        </section>
      ) : (
        <p className="rounded-lg bg-slate-100 p-4 text-sm text-slate-700">{labels.fields.noData}</p>
      )}
    </div>
  );
}
