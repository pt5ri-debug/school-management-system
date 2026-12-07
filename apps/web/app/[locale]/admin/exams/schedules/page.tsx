import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { AcademicForm, type AcademicFormField } from '@/components/academic/academic-form';
import { listClassrooms } from '@/lib/academic/service';
import {
  listAssessmentCategories,
  listExamPeriods,
  listExamSchedules,
} from '@/lib/exams/management';
import { hasPermission } from '@/lib/security/authorization';
import { getServerCsrfToken, getServerSession } from '@/lib/security/server-context';

export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ locale: string }> };

export default async function ExamSchedulesPage({ params }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const dictionary = getDictionary(locale);
  const ui = dictionary.admin.exams.management;
  if (!hasPermission(context, 'exam.view')) {
    return <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{ui.messages.forbidden}</p>;
  }
  const canManage = hasPermission(context, 'exam.schedule.manage');
  const canCancel = hasPermission(context, 'exam.schedule.publish');
  const [schedules, periods, categories, roomsPage] = await Promise.all([
    listExamSchedules(context),
    listExamPeriods(context),
    listAssessmentCategories(context),
    canManage && hasPermission(context, 'academic.classroom.view')
      ? listClassrooms(context)
      : Promise.resolve({ items: [] }),
  ]);
  const csrfToken = await getServerCsrfToken();
  const formLabels = {
    save: ui.actions.save,
    saved: ui.actions.saved,
    actionFailed: ui.actions.actionFailed,
    select: ui.actions.select,
    none: ui.actions.none,
  };
  const scheduleFields = (schedule: (typeof schedules)[number]): AcademicFormField[] => [
    {
      name: 'periodId',
      label: ui.fields.period,
      type: 'select',
      nullable: true,
      options: periods.map((period) => ({
        value: period.id,
        label: period.code,
      })),
    },
    {
      name: 'assessmentCategoryId',
      label: ui.fields.category,
      type: 'select',
      nullable: true,
      options: categories.map((category) => ({ value: category.id, label: category.nameEn })),
    },
    {
      name: 'startTime',
      label: ui.fields.startTime,
      type: 'text',
      initial: schedule.startTime ?? '',
    },
    {
      name: 'durationMinutes',
      label: ui.fields.durationMinutes,
      type: 'number',
      initial: schedule.durationMinutes ?? '',
      min: 1,
      max: 600,
    },
    {
      name: 'roomId',
      label: ui.fields.room,
      type: 'select',
      nullable: true,
      options: roomsPage.items.map((room) => ({
        value: room.id,
        label: `${room.code} · ${room.nameEn}`,
      })),
    },
    {
      name: 'termExceptionReason',
      label: ui.fields.reason,
      type: 'textarea',
      initial: '',
    },
    {
      name: 'version',
      label: ui.fields.version,
      type: 'number',
      initial: schedule.version,
      required: true,
      min: 1,
    },
  ];
  return (
    <div className="space-y-8">
      <header>
        <h2 className="text-2xl font-semibold text-ink">{ui.schedulesTitle}</h2>
        <p className="mt-1 max-w-3xl text-sm text-ink/65">{ui.schedulesSubtitle}</p>
      </header>
      <section className="overflow-x-auto rounded-2xl border border-ink/10 bg-card">
        <table className="min-w-full text-sm">
          <thead className="bg-ink/5 text-xs uppercase tracking-wide text-ink/55">
            <tr>
              <th className="px-4 py-3 text-start">{ui.fields.exam}</th>
              <th className="px-4 py-3 text-start">{ui.fields.section}</th>
              <th className="px-4 py-3 text-start">{ui.fields.date}</th>
              <th className="px-4 py-3 text-start">{ui.fields.startTime}</th>
              <th className="px-4 py-3 text-start">{ui.fields.room}</th>
              <th className="px-4 py-3 text-start">{ui.fields.status}</th>
              <th className="px-4 py-3 text-start">{ui.actions.select}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/5">
            {schedules.length === 0 ? (
              <tr>
                <td className="px-4 py-6 text-ink/55" colSpan={7}>
                  {ui.messages.noSchedules}
                </td>
              </tr>
            ) : (
              schedules.map((schedule) => (
                <tr key={schedule.examId} className="align-top">
                  <td className="px-4 py-3">
                    <div className="font-medium">{schedule.code}</div>
                    <div className="text-xs text-ink/55">{schedule.nameEn}</div>
                  </td>
                  <td className="px-4 py-3">{schedule.sectionNameEn}</td>
                  <td className="px-4 py-3">{schedule.examDate.toISOString().slice(0, 10)}</td>
                  <td className="px-4 py-3">{schedule.startTime ?? '—'}</td>
                  <td className="px-4 py-3">{schedule.roomNameEn ?? '—'}</td>
                  <td className="px-4 py-3">
                    {schedule.isCancelled
                      ? ui.statuses.CANCELLED
                      : ((ui.statuses as Record<string, string>)[schedule.status] ??
                        schedule.status)}
                  </td>
                  <td className="space-y-2 px-4 py-3">
                    {canManage ? (
                      <details>
                        <summary className="cursor-pointer text-xs text-brand">
                          {ui.actions.saveSchedule}
                        </summary>
                        <div className="mt-2 min-w-72">
                          <AcademicForm
                            endpoint={`/api/v1/admin/exams/schedules/${schedule.examId}`}
                            method="PATCH"
                            fields={scheduleFields(schedule)}
                            csrfToken={csrfToken}
                            labels={formLabels}
                          />
                        </div>
                      </details>
                    ) : null}
                    {canCancel && !schedule.isCancelled ? (
                      <details>
                        <summary className="cursor-pointer text-xs text-brand">
                          {ui.actions.cancelPeriod}
                        </summary>
                        <div className="mt-2 min-w-72">
                          <AcademicForm
                            endpoint={`/api/v1/admin/exams/schedules/${schedule.examId}/cancel`}
                            fields={[
                              {
                                name: 'reason',
                                label: ui.fields.reason,
                                type: 'textarea',
                                required: true,
                              },
                            ]}
                            csrfToken={csrfToken}
                            labels={formLabels}
                          />
                        </div>
                      </details>
                    ) : null}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}
