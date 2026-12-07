import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import {
  AttendanceActionButton,
  AttendanceForm,
  AttendanceRecordEditor,
} from '@/components/attendance/attendance-client';
import { getRegister } from '@/lib/attendance/registers';
import { getAttendanceSettings } from '@/lib/attendance/settings';
import { hasPermission } from '@/lib/security/authorization';
import { getServerCsrfToken, getServerSession } from '@/lib/security/server-context';

export const dynamic = 'force-dynamic';
type PageProps = { params: Promise<{ locale: string; id: string }> };

export default async function RegisterDetailPage({ params }: PageProps) {
  const { locale, id } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const dictionary = getDictionary(locale);
  const labels = dictionary.admin.attendance;
  if (!hasPermission(context, 'attendance.register.view')) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{labels.messages.forbidden}</p>
    );
  }
  const statusLabel = (status: string) =>
    (labels.statuses as Record<string, string>)[status] ?? status;
  const register = await getRegister(context, id);
  const settings = hasPermission(context, 'attendance.register.view')
    ? await getAttendanceSettings(context, register.branchId)
    : null;
  const csrfToken = await getServerCsrfToken();
  const canEdit =
    hasPermission(context, 'attendance.record.update') && register.status !== 'FINALIZED';
  const canBulk =
    hasPermission(context, 'attendance.record.bulk') && register.status !== 'FINALIZED';
  const canSubmit =
    hasPermission(context, 'attendance.register.submit') &&
    ['OPEN', 'IN_PROGRESS', 'REOPENED'].includes(register.status);
  const canFinalize =
    hasPermission(context, 'attendance.register.finalize') && register.status === 'SUBMITTED';
  const canReopen =
    hasPermission(context, 'attendance.register.reopen') &&
    register.status === 'FINALIZED' &&
    (settings?.allowReopen ?? true);
  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            href={`/${locale}/admin/attendance/registers`}
            className="text-sm font-semibold text-brand"
          >
            ← {labels.actions.back}
          </Link>
          <h2 className="mt-2 text-2xl font-semibold text-ink">{labels.registerTitle}</h2>
          <p className="mt-1 text-sm text-ink/65">
            {register.attendanceDate} ·{' '}
            {locale === 'ar' ? register.sectionNameAr : register.sectionNameEn} ·{' '}
            {locale === 'ar' ? register.branchNameAr : register.branchNameEn}
          </p>
          <p className="mt-1 text-sm text-ink/65">
            {labels.fields.status}:{' '}
            <span className="font-semibold">{statusLabel(register.status)}</span> ·{' '}
            {labels.fields.recorded}: {register.recordedCount}/{register.expectedCount}
            {register.missingCount > 0 ? (
              <span className="ms-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-900">
                {labels.fields.missing}: {register.missingCount}
              </span>
            ) : null}
          </p>
          {register.isException ? (
            <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
              {labels.fields.isException}: {register.exceptionReason}
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canSubmit ? (
            <AttendanceActionButton
              endpoint={`/api/v1/admin/attendance/registers/${register.id}/submit`}
              label={labels.actions.submit}
              csrfToken={csrfToken}
              successMessage={labels.messages.saved}
            />
          ) : null}
          {canFinalize ? (
            <AttendanceActionButton
              endpoint={`/api/v1/admin/attendance/registers/${register.id}/finalize`}
              label={labels.actions.finalize}
              csrfToken={csrfToken}
              successMessage={labels.messages.saved}
              variant="primary"
            />
          ) : null}
          {canBulk ? (
            <AttendanceActionButton
              endpoint={`/api/v1/admin/attendance/registers/${register.id}/bulk`}
              label={labels.actions.markAllPresent}
              csrfToken={csrfToken}
              body={{ status: 'PRESENT' }}
              successMessage={labels.messages.saved}
            />
          ) : null}
        </div>
      </header>

      {register.status === 'FINALIZED' ? (
        <p className="rounded-lg bg-slate-100 px-4 py-3 text-sm text-slate-800">
          {labels.messages.finalized}
        </p>
      ) : null}

      <section className="overflow-x-auto rounded-2xl border border-ink/10 bg-card">
        <table className="min-w-full text-sm">
          <thead className="bg-ink/5 text-xs uppercase tracking-wide text-ink/55">
            <tr>
              <th className="px-4 py-3 text-start">{labels.fields.student}</th>
              <th className="px-4 py-3 text-start">{labels.fields.status}</th>
              <th className="px-4 py-3 text-start">{labels.fields.arrivalTime}</th>
              <th className="px-4 py-3 text-start">{labels.fields.earlyDepartureTime}</th>
              <th className="px-4 py-3 text-start">{labels.fields.remarks}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/5">
            {register.records.map((record) => (
              <tr key={record.id}>
                <td className="px-4 py-3">
                  <p className="font-semibold text-ink">
                    {locale === 'ar' ? record.nameAr || record.nameEn : record.nameEn}
                  </p>
                  <p className="text-xs text-ink/55">{record.studentNumber}</p>
                  {record.excuseStatus ? (
                    <p className="text-xs text-amber-800">{statusLabel(record.excuseStatus)}</p>
                  ) : null}
                </td>
                <td className="px-4 py-3">
                  <AttendanceRecordEditor
                    registerId={register.id}
                    record={record}
                    csrfToken={csrfToken}
                    disabled={!canEdit}
                    reopened={register.status === 'REOPENED'}
                    labels={{
                      status: labels.fields.status,
                      arrivalTime: labels.fields.arrivalTime,
                      earlyDepartureTime: labels.fields.earlyDepartureTime,
                      remarks: labels.fields.remarks,
                      reason: labels.fields.correctionReason,
                      save: labels.actions.save,
                      statuses: labels.statuses,
                    }}
                  />
                </td>
                <td className="px-4 py-3">{record.arrivalTime ?? '—'}</td>
                <td className="px-4 py-3">{record.earlyDepartureTime ?? '—'}</td>
                <td className="px-4 py-3">{record.remarks ?? '—'}</td>
              </tr>
            ))}
            {register.records.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-sm text-ink/55">
                  {labels.fields.noData}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </section>

      {canReopen ? (
        <section className="rounded-2xl border border-ink/10 bg-card p-5">
          <h3 className="mb-3 text-lg font-semibold text-ink">{labels.actions.reopen}</h3>
          <AttendanceForm
            endpoint={`/api/v1/admin/attendance/registers/${register.id}/reopen`}
            fields={[
              {
                name: 'reason',
                label: labels.fields.correctionReason,
                type: 'textarea',
                required: true,
              },
            ]}
            submitLabel={labels.actions.reopen}
            csrfToken={csrfToken}
            successMessage={labels.messages.saved}
            errorMessage={labels.messages.actionFailed}
            compact
          />
        </section>
      ) : null}
    </div>
  );
}
