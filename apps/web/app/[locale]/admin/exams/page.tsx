import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { AcademicForm, type AcademicFormField } from '@/components/academic/academic-form';
import { listAcademicTerms, listSections } from '@/lib/academic/service';
import { listExams, listGradingScales } from '@/lib/exams/service';
import { hasPermission } from '@/lib/security/authorization';
import { getServerCsrfToken, getServerSession } from '@/lib/security/server-context';

export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ locale: string }> };

export default async function ExamsPage({ params }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const dictionary = getDictionary(locale);
  const labels = dictionary.admin.exams;
  if (!hasPermission(context, 'exam.view')) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{labels.messages.forbidden}</p>
    );
  }
  const canManage = hasPermission(context, 'exam.manage');
  const [exams, sectionsPage, termsPage, scales] = await Promise.all([
    listExams(context),
    canManage ? listSections(context) : Promise.resolve({ items: [] }),
    canManage ? listAcademicTerms(context) : Promise.resolve({ items: [] }),
    canManage ? listGradingScales(context) : Promise.resolve([]),
  ]);
  const fields: AcademicFormField[] = [
    {
      name: 'sectionId',
      label: labels.fields.section,
      type: 'select',
      required: true,
      options: sectionsPage.items.map((section) => ({
        value: section.id,
        label: `${section.branchNameEn} · ${section.gradeNameEn} · ${section.nameEn} (${section.academicYearName})`,
      })),
    },
    {
      name: 'termId',
      label: labels.fields.term,
      type: 'select',
      nullable: true,
      options: termsPage.items.map((term) => ({
        value: term.id,
        label: `${term.academicYearName} · ${term.nameEn}`,
      })),
    },
    {
      name: 'gradingScaleId',
      label: labels.fields.gradingScale,
      type: 'select',
      nullable: true,
      options: scales.map((scale) => ({
        value: scale.id,
        label: `${scale.code} · ${scale.nameEn}`,
      })),
    },
    { name: 'code', label: labels.fields.code, type: 'text', required: true },
    { name: 'nameEn', label: labels.fields.nameEn, type: 'text', required: true },
    { name: 'nameAr', label: labels.fields.nameAr, type: 'text', required: true },
    { name: 'assessmentType', label: labels.fields.assessmentType, type: 'text', required: true },
    { name: 'examDate', label: labels.fields.examDate, type: 'date', required: true },
  ];
  const csrfToken = await getServerCsrfToken();
  return (
    <div className="space-y-8">
      <header>
        <h2 className="text-2xl font-semibold text-ink">{labels.listTitle}</h2>
        <p className="mt-1 max-w-3xl text-sm text-ink/65">{labels.listSubtitle}</p>
      </header>
      {canManage ? (
        <section className="space-y-3">
          <h3 className="text-lg font-semibold text-ink">{labels.newTitle}</h3>
          <p className="text-sm text-ink/60">{labels.newSubtitle}</p>
          <AcademicForm
            endpoint="/api/v1/admin/exams"
            method="POST"
            csrfToken={csrfToken}
            fields={fields}
            labels={{
              save: labels.actions.save,
              saved: labels.actions.saved,
              actionFailed: labels.actions.actionFailed,
              select: labels.actions.select,
              none: labels.actions.none,
            }}
            submitLabel={labels.actions.create}
            onDoneHref={`/${locale}/admin/exams`}
          />
        </section>
      ) : null}
      <section className="overflow-hidden rounded-2xl border border-ink/10 bg-card shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="bg-ink/5 text-xs uppercase tracking-wide text-ink/55">
            <tr>
              <th className="px-4 py-3">{labels.fields.code}</th>
              <th className="px-4 py-3">{labels.fields.nameEn}</th>
              <th className="px-4 py-3">{labels.fields.section}</th>
              <th className="px-4 py-3">{labels.fields.assessmentType}</th>
              <th className="px-4 py-3">{labels.fields.examDate}</th>
              <th className="px-4 py-3">{labels.fields.status}</th>
              <th className="px-4 py-3">{labels.fields.subjectCount}</th>
              <th className="px-4 py-3">{labels.fields.markCount}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/10">
            {exams.map((exam) => (
              <tr key={exam.id}>
                <td className="px-4 py-3 font-medium text-ink">
                  <Link href={`/${locale}/admin/exams/${exam.id}`} className="text-brand">
                    {exam.code}
                  </Link>
                </td>
                <td className="px-4 py-3">{exam.nameEn}</td>
                <td className="px-4 py-3">
                  {exam.gradeNameEn} · {exam.sectionNameEn}
                </td>
                <td className="px-4 py-3">{exam.assessmentType}</td>
                <td className="px-4 py-3">{exam.examDate.toISOString().slice(0, 10)}</td>
                <td className="px-4 py-3">
                  {labels.statuses[exam.status as keyof typeof labels.statuses] ?? exam.status}
                </td>
                <td className="px-4 py-3">{exam.subjectCount}</td>
                <td className="px-4 py-3">{exam.markCount}</td>
              </tr>
            ))}
            {exams.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-6 text-center text-ink/50">
                  {labels.messages.noExams}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </section>
    </div>
  );
}
