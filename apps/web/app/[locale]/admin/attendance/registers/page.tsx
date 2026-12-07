import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { listAcademicYears, listBranches, listSections } from '@/lib/academic/service';
import { AttendanceForm } from '@/components/attendance/attendance-client';
import { listRegisters } from '@/lib/attendance/registers';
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

export default async function RegistersPage({ params, searchParams }: PageProps) {
  const { locale } = await params;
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
  const query = await searchParams;
  const branchId = first(query.branchId);
  const academicYearId = first(query.academicYearId);
  const sectionId = first(query.sectionId);
  const from = first(query.from);
  const to = first(query.to);
  const status = first(query.status);
  const [branches, years, sections, page] = await Promise.all([
    hasPermission(context, 'branch.view') ? listBranches(context) : Promise.resolve([]),
    hasPermission(context, 'academic.year.view') ? listAcademicYears(context) : Promise.resolve([]),
    hasPermission(context, 'academic.section.view')
      ? listSections(context, { pageSize: 100, branchId: branchId || undefined })
      : Promise.resolve({ items: [] }),
    listRegisters(context, {
      branchId: branchId || undefined,
      academicYearId: academicYearId || undefined,
      sectionId: sectionId || undefined,
      status: (status as never) || undefined,
      from: from || undefined,
      to: to || undefined,
      pageSize: 50,
    }),
  ]);
  const canOpen = hasPermission(context, 'attendance.record.create');
  const csrfToken = await getServerCsrfToken();
  return (
    <div className="space-y-8">
      <header>
        <h2 className="text-2xl font-semibold text-ink">{labels.registersTitle}</h2>
        <p className="mt-1 max-w-4xl text-sm text-ink/65">{labels.registersSubtitle}</p>
      </header>

      {canOpen ? (
        <section className="rounded-2xl border border-ink/10 bg-card p-5">
          <h3 className="mb-4 text-lg font-semibold text-ink">{labels.actions.openRegister}</h3>
          <AttendanceForm
            endpoint="/api/v1/admin/attendance/registers"
            fields={[
              {
                name: 'branchId',
                label: labels.fields.branch,
                type: 'select',
                required: true,
                options: branches.map((branch) => ({
                  value: branch.id,
                  label: locale === 'ar' ? branch.nameAr : branch.nameEn,
                })),
              },
              {
                name: 'academicYearId',
                label: labels.fields.academicYear,
                type: 'select',
                required: true,
                options: years.map((year) => ({ value: year.id, label: year.name })),
              },
              {
                name: 'sectionId',
                label: labels.fields.section,
                type: 'select',
                required: true,
                options: sections.items.map((section) => ({
                  value: section.id,
                  label: `${section.code} — ${locale === 'ar' ? section.nameAr : section.nameEn}`,
                })),
              },
              { name: 'date', label: labels.fields.date, type: 'date', required: true },
              {
                name: 'exceptionReason',
                label: labels.fields.exceptionReason,
                placeholder: labels.messages.nonWorkingDay,
              },
            ]}
            submitLabel={labels.actions.openRegister}
            csrfToken={csrfToken}
            successMessage={labels.messages.saved}
            errorMessage={labels.messages.actionFailed}
          />
        </section>
      ) : null}

      <section className="rounded-2xl border border-ink/10 bg-card p-5">
        <form method="get" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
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
          <div className="flex items-end">
            <button className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white">
              {labels.actions.view}
            </button>
          </div>
        </form>
      </section>

      <section className="overflow-x-auto rounded-2xl border border-ink/10 bg-card">
        <table className="min-w-full text-sm">
          <thead className="bg-ink/5 text-start text-xs uppercase tracking-wide text-ink/55">
            <tr>
              <th className="px-4 py-3 text-start">{labels.fields.date}</th>
              <th className="px-4 py-3 text-start">{labels.fields.branch}</th>
              <th className="px-4 py-3 text-start">{labels.fields.section}</th>
              <th className="px-4 py-3 text-start">{labels.fields.status}</th>
              <th className="px-4 py-3 text-start">{labels.fields.recorded}</th>
              <th className="px-4 py-3 text-start">{labels.fields.actions}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/5">
            {page.items.map((register) => (
              <tr key={register.id}>
                <td className="px-4 py-3">{register.attendanceDate}</td>
                <td className="px-4 py-3">
                  {locale === 'ar' ? register.branchNameAr : register.branchNameEn}
                </td>
                <td className="px-4 py-3">
                  {locale === 'ar' ? register.sectionNameAr : register.sectionNameEn}
                </td>
                <td className="px-4 py-3">{labels.statuses[register.status] ?? register.status}</td>
                <td className="px-4 py-3">
                  {register.recordedCount}/{register.expectedCount}
                </td>
                <td className="px-4 py-3">
                  <Link
                    href={`/${locale}/admin/attendance/registers/${register.id}`}
                    className="rounded-lg border border-ink/15 px-3 py-1.5 text-xs font-semibold text-ink/75"
                  >
                    {labels.actions.view}
                  </Link>
                </td>
              </tr>
            ))}
            {page.items.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-sm text-ink/55">
                  {labels.fields.noData}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </section>
    </div>
  );
}
