import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { listStudents } from '@/lib/admissions/people';
import { AttendanceForm } from '@/components/attendance/attendance-client';
import { listExcuses } from '@/lib/attendance/excuses';
import { hasAnyPermission, hasPermission } from '@/lib/security/authorization';
import { getServerCsrfToken, getServerSession } from '@/lib/security/server-context';

export const dynamic = 'force-dynamic';
type PageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? '') : (value ?? '');
}

const actionsByStatus: Record<string, string[]> = {
  SUBMITTED: ['START_REVIEW', 'APPROVE', 'REJECT', 'RETURN_FOR_CORRECTION'],
  UNDER_REVIEW: ['APPROVE', 'REJECT', 'RETURN_FOR_CORRECTION'],
  RETURNED_FOR_CORRECTION: ['RESUBMIT'],
};

export default async function ExcusesPage({ params, searchParams }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const dictionary = getDictionary(locale);
  const labels = dictionary.admin.attendance;
  if (
    !hasAnyPermission(context, [
      'attendance.excuse.submit',
      'attendance.excuse.review',
      'attendance.excuse.approve',
      'attendance.excuse.reject',
    ])
  ) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{labels.messages.forbidden}</p>
    );
  }
  const canSubmit = hasPermission(context, 'attendance.excuse.submit');
  const statusLabel = (status: string) =>
    (labels.statuses as Record<string, string>)[status] ?? status;
  const categoryLabel = (category: string) =>
    (labels.categories as Record<string, string>)[category] ?? category;
  const query = await searchParams;
  const status = first(query.status);
  const studentId = first(query.studentId);
  const from = first(query.from);
  const to = first(query.to);
  const [students, page, csrfToken] = await Promise.all([
    hasPermission(context, 'student.profile.view')
      ? listStudents(context, { pageSize: 100 })
      : Promise.resolve({ items: [] }),
    listExcuses(context, {
      status: (status as never) || undefined,
      studentId: studentId || undefined,
      from: from || undefined,
      to: to || undefined,
      pageSize: 50,
    }),
    getServerCsrfToken(),
  ]);
  return (
    <div className="space-y-8">
      <header>
        <h2 className="text-2xl font-semibold text-ink">{labels.excusesTitle}</h2>
        <p className="mt-1 max-w-4xl text-sm text-ink/65">{labels.excusesSubtitle}</p>
        <p className="mt-2 max-w-4xl rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
          {labels.messages.excuseApprovedNoStatusChange}
        </p>
      </header>

      {canSubmit ? (
        <section className="rounded-2xl border border-ink/10 bg-card p-5">
          <h3 className="mb-4 text-lg font-semibold text-ink">{labels.actions.addExcuse}</h3>
          <AttendanceForm
            endpoint="/api/v1/admin/attendance/excuses"
            fields={[
              {
                name: 'studentId',
                label: labels.fields.student,
                type: 'select',
                required: true,
                options: students.items.map((student) => ({
                  value: student.id,
                  label: `${student.studentNumber} — ${
                    locale === 'ar' ? student.nameAr || student.nameEn : student.nameEn
                  }`,
                })),
              },
              { name: 'dateFrom', label: labels.fields.dateFrom, type: 'date', required: true },
              { name: 'dateTo', label: labels.fields.dateTo, type: 'date', required: true },
              {
                name: 'category',
                label: labels.fields.category,
                type: 'select',
                required: true,
                options: Object.entries(labels.categories).map(([value, label]) => ({
                  value,
                  label,
                })),
              },
              {
                name: 'source',
                label: labels.fields.source,
                type: 'select',
                required: true,
                options: Object.entries(labels.sources).map(([value, label]) => ({
                  value,
                  label,
                })),
              },
              { name: 'reason', label: labels.fields.reason, type: 'textarea', required: true },
            ]}
            submitLabel={labels.actions.addExcuse}
            csrfToken={csrfToken}
            successMessage={labels.messages.saved}
            errorMessage={labels.messages.actionFailed}
          />
        </section>
      ) : null}

      <section className="rounded-2xl border border-ink/10 bg-card p-5">
        <form method="get" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <label className="space-y-1 text-sm">
            <span className="font-medium text-ink">{labels.fields.student}</span>
            <select
              name="studentId"
              defaultValue={studentId}
              className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
            >
              <option value="">—</option>
              {students.items.map((student) => (
                <option key={student.id} value={student.id}>
                  {student.studentNumber} —{' '}
                  {locale === 'ar' ? student.nameAr || student.nameEn : student.nameEn}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-sm">
            <span className="font-medium text-ink">{labels.fields.status}</span>
            <select
              name="status"
              defaultValue={status}
              className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
            >
              <option value="">—</option>
              {['SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'RETURNED_FOR_CORRECTION'].map(
                (value) => (
                  <option key={value} value={value}>
                    {(labels.statuses as Record<string, string>)[value] ?? value}
                  </option>
                ),
              )}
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

      <section className="space-y-4">
        {page.items.map((excuse) => {
          const actions = actionsByStatus[excuse.status] ?? [];
          return (
            <article key={excuse.id} className="rounded-2xl border border-ink/10 bg-card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-semibold text-ink">
                    {locale === 'ar'
                      ? excuse.studentNameAr || excuse.studentNameEn
                      : excuse.studentNameEn}
                  </h3>
                  <p className="text-xs text-ink/55">
                    {excuse.studentNumber} · {excuse.dateFrom} → {excuse.dateTo} ·{' '}
                    {statusLabel(excuse.status)}
                  </p>
                </div>
                <span className="rounded-full bg-ink/5 px-3 py-1 text-xs font-semibold text-ink/70">
                  {categoryLabel(excuse.category)}
                </span>
              </div>
              <p className="mt-3 text-sm text-ink/75">{excuse.reason}</p>
              {excuse.rejectionReason ? (
                <p className="mt-2 text-xs text-red-700">
                  {labels.fields.rejectionReason}: {excuse.rejectionReason}
                </p>
              ) : null}
              {excuse.documents.length > 0 ? (
                <p className="mt-2 text-xs text-ink/55">
                  {labels.fields.attachments}: {excuse.documents.length}
                </p>
              ) : null}
              {actions.length > 0 ? (
                <div className="mt-4 border-t border-ink/10 pt-4">
                  <AttendanceForm
                    endpoint={`/api/v1/admin/attendance/excuses/${excuse.id}/action`}
                    fields={[
                      {
                        name: 'action',
                        label: labels.fields.actions,
                        type: 'select',
                        required: true,
                        options: actions.map((action) => ({
                          value: action,
                          label:
                            action === 'START_REVIEW'
                              ? labels.actions.startReview
                              : action === 'APPROVE'
                                ? labels.actions.approve
                                : action === 'REJECT'
                                  ? labels.actions.reject
                                  : action === 'RETURN_FOR_CORRECTION'
                                    ? labels.actions.returnForCorrection
                                    : labels.actions.resubmit,
                        })),
                      },
                      { name: 'comment', label: labels.fields.reviewComments, type: 'textarea' },
                      {
                        name: 'rejectionReason',
                        label: labels.fields.rejectionReason,
                        type: 'textarea',
                      },
                    ]}
                    submitLabel={labels.actions.save}
                    csrfToken={csrfToken}
                    successMessage={labels.messages.saved}
                    errorMessage={labels.messages.actionFailed}
                    compact
                  />
                </div>
              ) : null}
            </article>
          );
        })}
        {page.items.length === 0 ? (
          <p className="rounded-2xl border border-ink/10 bg-card p-6 text-sm text-ink/55">
            {labels.fields.noData}
          </p>
        ) : null}
      </section>
    </div>
  );
}
