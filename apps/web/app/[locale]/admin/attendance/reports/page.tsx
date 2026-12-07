import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { listAcademicYears, listBranches, listSections } from '@/lib/academic/service';
import { AttendanceDownloadButton } from '@/components/attendance/attendance-client';
import { getAttendanceReport } from '@/lib/attendance/reports';
import type { AttendanceReportType } from '@/lib/attendance/constants';
import { hasPermission } from '@/lib/security/authorization';
import { getServerSession } from '@/lib/security/server-context';

export const dynamic = 'force-dynamic';
type PageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? '') : (value ?? '');
}

export default async function ReportsPage({ params, searchParams }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const dictionary = getDictionary(locale);
  const labels = dictionary.admin.attendance;
  if (!hasPermission(context, 'attendance.report.view')) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{labels.messages.forbidden}</p>
    );
  }
  const statusLabel = (status: string) =>
    (labels.statuses as Record<string, string>)[status] ?? status;
  const query = await searchParams;
  const type = (first(query.type) || 'YEAR') as AttendanceReportType;
  const branchId = first(query.branchId);
  const academicYearId = first(query.academicYearId);
  const sectionId = first(query.sectionId);
  const studentId = first(query.studentId);
  const from = first(query.from);
  const to = first(query.to);
  const [branches, years, sections, report] = await Promise.all([
    hasPermission(context, 'branch.view') ? listBranches(context) : Promise.resolve([]),
    hasPermission(context, 'academic.year.view') ? listAcademicYears(context) : Promise.resolve([]),
    hasPermission(context, 'academic.section.view')
      ? listSections(context, { pageSize: 100, branchId: branchId || undefined })
      : Promise.resolve({ items: [] }),
    getAttendanceReport(context, {
      type,
      branchId: branchId || undefined,
      academicYearId: academicYearId || undefined,
      sectionId: sectionId || undefined,
      studentId: studentId || undefined,
      from: from ? new Date(`${from}T00:00:00.000Z`) : undefined,
      to: to ? new Date(`${to}T00:00:00.000Z`) : undefined,
    }),
  ]);
  const exportParams = new URLSearchParams();
  for (const [key, value] of Object.entries({
    type,
    branchId,
    academicYearId,
    sectionId,
    studentId,
    from,
    to,
  })) {
    if (value) exportParams.set(key, value);
  }
  return (
    <div className="space-y-8">
      <header>
        <h2 className="text-2xl font-semibold text-ink">{labels.reportsTitle}</h2>
        <p className="mt-1 max-w-4xl text-sm text-ink/65">{labels.reportsSubtitle}</p>
        <p className="mt-2 max-w-4xl rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">
          {labels.messages.attendanceFormula}
        </p>
      </header>

      <section className="rounded-2xl border border-ink/10 bg-card p-5">
        <form method="get" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="space-y-1 text-sm">
            <span className="font-medium text-ink">{labels.fields.reportType}</span>
            <select
              name="type"
              defaultValue={type}
              className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
            >
              {Object.entries(labels.reports).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-sm">
            <span className="font-medium text-ink">{labels.fields.branch}</span>
            <select
              name="branchId"
              defaultValue={branchId}
              className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
            >
              <option value="">—</option>
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {locale === 'ar' ? branch.nameAr : branch.nameEn}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-sm">
            <span className="font-medium text-ink">{labels.fields.academicYear}</span>
            <select
              name="academicYearId"
              defaultValue={academicYearId}
              className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
            >
              <option value="">—</option>
              {years.map((year) => (
                <option key={year.id} value={year.id}>
                  {year.name}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-sm">
            <span className="font-medium text-ink">{labels.fields.section}</span>
            <select
              name="sectionId"
              defaultValue={sectionId}
              className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
            >
              <option value="">—</option>
              {sections.items.map((section) => (
                <option key={section.id} value={section.id}>
                  {section.code} — {locale === 'ar' ? section.nameAr : section.nameEn}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-sm">
            <span className="font-medium text-ink">{labels.fields.from}</span>
            <input
              type="date"
              name="from"
              defaultValue={from}
              className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
            />
          </label>
          <label className="space-y-1 text-sm">
            <span className="font-medium text-ink">{labels.fields.to}</span>
            <input
              type="date"
              name="to"
              defaultValue={to}
              className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
            />
          </label>
          <div className="flex items-end gap-2">
            <button className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white">
              {labels.actions.view}
            </button>
            {hasPermission(context, 'attendance.report.export') ? (
              <AttendanceDownloadButton
                endpoint={`/api/v1/admin/attendance/reports/export?${exportParams.toString()}`}
                label={labels.actions.exportCsv}
              />
            ) : null}
          </div>
        </form>
        <p className="mt-3 text-xs text-ink/55">
          {report.from} → {report.to}
          {report.calendarConfigured ? '' : ` · ${labels.fields.calendarNotConfigured}`}
        </p>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          [labels.fields.expectedDays, report.totals.expectedDays],
          [labels.fields.recordedDays, report.totals.recordedDays],
          [labels.fields.excusedAbsenceDays, report.totals.excusedAbsenceDays],
          [labels.fields.unexcusedAbsenceDays, report.totals.unexcusedAbsenceDays],
          [labels.fields.attendanceRate, report.totals.attendanceRate ?? '—'],
          [labels.fields.absenceRate, report.totals.absenceRate ?? '—'],
          [labels.fields.unrecordedDays, report.totals.unrecordedDays],
        ].map(([label, value]) => (
          <div key={String(label)} className="rounded-2xl border border-ink/10 bg-card p-5">
            <p className="text-xs uppercase tracking-wide text-ink/45">{label}</p>
            <p className="mt-2 text-2xl font-semibold text-ink">{value}</p>
          </div>
        ))}
      </section>

      {report.groups.length > 0 ? (
        <section className="overflow-x-auto rounded-2xl border border-ink/10 bg-card">
          <table className="min-w-full text-sm">
            <thead className="bg-ink/5 text-xs uppercase tracking-wide text-ink/55">
              <tr>
                <th className="px-4 py-3 text-start">{labels.fields.section}</th>
                <th className="px-4 py-3 text-start">{labels.fields.expectedDays}</th>
                <th className="px-4 py-3 text-start">{labels.fields.presentDays}</th>
                <th className="px-4 py-3 text-start">{labels.fields.excusedAbsenceDays}</th>
                <th className="px-4 py-3 text-start">{labels.fields.unexcusedAbsenceDays}</th>
                <th className="px-4 py-3 text-start">{labels.fields.attendanceRate}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink/5">
              {report.groups.map((group) => (
                <tr key={group.key}>
                  <td className="px-4 py-3">{locale === 'ar' ? group.nameAr : group.nameEn}</td>
                  <td className="px-4 py-3">{group.expectedDays}</td>
                  <td className="px-4 py-3">{group.presentDays}</td>
                  <td className="px-4 py-3">{group.excusedAbsenceDays}</td>
                  <td className="px-4 py-3">{group.unexcusedAbsenceDays}</td>
                  <td className="px-4 py-3">{group.attendanceRate ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}

      <section className="overflow-x-auto rounded-2xl border border-ink/10 bg-card">
        <table className="min-w-full text-sm">
          <thead className="bg-ink/5 text-xs uppercase tracking-wide text-ink/55">
            <tr>
              <th className="px-4 py-3 text-start">{labels.fields.student}</th>
              <th className="px-4 py-3 text-start">{labels.fields.section}</th>
              <th className="px-4 py-3 text-start">{labels.fields.expectedDays}</th>
              <th className="px-4 py-3 text-start">{labels.fields.presentDays}</th>
              <th className="px-4 py-3 text-start">{labels.fields.lateDays}</th>
              <th className="px-4 py-3 text-start">{labels.fields.excusedAbsenceDays}</th>
              <th className="px-4 py-3 text-start">{labels.fields.unexcusedAbsenceDays}</th>
              <th className="px-4 py-3 text-start">{labels.fields.attendanceRate}</th>
              <th className="px-4 py-3 text-start">{labels.fields.maxConsecutiveAbsences}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/5">
            {report.rows.map((row) => (
              <tr key={row.studentId}>
                <td className="px-4 py-3">
                  <p className="font-semibold text-ink">
                    {locale === 'ar' ? row.nameAr || row.nameEn : row.nameEn}
                  </p>
                  <p className="text-xs text-ink/55">{row.studentNumber}</p>
                </td>
                <td className="px-4 py-3">
                  {locale === 'ar' ? row.sectionNameAr : row.sectionNameEn}
                </td>
                <td className="px-4 py-3">{row.expectedDays}</td>
                <td className="px-4 py-3">{row.presentDays}</td>
                <td className="px-4 py-3">{row.lateDays}</td>
                <td className="px-4 py-3">{row.excusedAbsenceDays}</td>
                <td className="px-4 py-3">{row.unexcusedAbsenceDays}</td>
                <td className="px-4 py-3">{row.attendanceRate ?? '—'}</td>
                <td className="px-4 py-3">
                  {row.maxConsecutiveAbsences}
                  {row.consecutiveAlert ? (
                    <span className="ms-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-900">
                      {labels.fields.consecutiveAlert}
                    </span>
                  ) : null}
                </td>
              </tr>
            ))}
            {report.rows.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-4 py-6 text-sm text-ink/55">
                  {labels.fields.noData}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </section>

      {report.events.length > 0 ? (
        <section className="overflow-x-auto rounded-2xl border border-ink/10 bg-card">
          <h3 className="px-4 pt-4 text-lg font-semibold text-ink">
            {labels.reports.STUDENT_HISTORY}
          </h3>
          <table className="mt-3 min-w-full text-sm">
            <thead className="bg-ink/5 text-xs uppercase tracking-wide text-ink/55">
              <tr>
                <th className="px-4 py-3 text-start">{labels.fields.date}</th>
                <th className="px-4 py-3 text-start">{labels.fields.student}</th>
                <th className="px-4 py-3 text-start">{labels.fields.status}</th>
                <th className="px-4 py-3 text-start">{labels.fields.arrivalTime}</th>
                <th className="px-4 py-3 text-start">{labels.fields.earlyDepartureTime}</th>
                <th className="px-4 py-3 text-start">{labels.fields.remarks}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink/5">
              {report.events.map((event) => (
                <tr key={event.recordId}>
                  <td className="px-4 py-3">{event.attendanceDate}</td>
                  <td className="px-4 py-3">
                    {locale === 'ar' ? event.nameAr || event.nameEn : event.nameEn}
                  </td>
                  <td className="px-4 py-3">{statusLabel(event.status)}</td>
                  <td className="px-4 py-3">{event.arrivalTime ?? '—'}</td>
                  <td className="px-4 py-3">{event.earlyDepartureTime ?? '—'}</td>
                  <td className="px-4 py-3">{event.remarks ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}
    </div>
  );
}
