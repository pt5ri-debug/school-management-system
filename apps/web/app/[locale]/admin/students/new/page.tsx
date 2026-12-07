import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { AcademicForm, type AcademicFormField } from '@/components/academic/academic-form';
import { listSections } from '@/lib/academic/service';
import { hasPermission } from '@/lib/security/authorization';
import { getServerCsrfToken, getServerSession } from '@/lib/security/server-context';

export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ locale: string }> };

export default async function RegisterStudentPage({ params }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const dictionary = getDictionary(locale);
  const labels = dictionary.admin.admissions;
  const allowed =
    hasPermission(context, 'student.profile.create') &&
    hasPermission(context, 'enrollment.create') &&
    hasPermission(context, 'guardian.manage');
  if (!allowed) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{labels.messages.forbidden}</p>
    );
  }
  const sectionsResult = hasPermission(context, 'academic.section.view')
    ? await listSections(context, { status: 'ACTIVE', pageSize: 100 })
    : { items: [] };
  const sectionOptions = sectionsResult.items.map((section) => ({
    value: section.id,
    label: `${locale === 'ar' ? section.branchNameAr : section.branchNameEn} / ${
      section.academicYearName
    } / ${locale === 'ar' ? section.gradeNameAr : section.gradeNameEn} / ${
      locale === 'ar' ? section.nameAr : section.nameEn
    } (${section.enrolledCount}/${section.capacity})`,
  }));
  const fields: AcademicFormField[] = [
    {
      name: 'sectionId',
      label: labels.fields.section,
      type: 'select',
      required: true,
      options: sectionOptions,
    },
    {
      name: 'enrollmentDate',
      label: labels.fields.enrollmentDate,
      type: 'date',
      required: true,
    },
    {
      name: 'enrollmentType',
      label: labels.fields.enrollmentType,
      type: 'select',
      required: true,
      options: Object.entries(labels.enrollmentTypes)
        .filter(([value]) => ['NEW', 'TRANSFER'].includes(value))
        .map(([value, label]) => ({ value, label })),
    },
    { name: 'nameEn', label: labels.fields.studentNameEn, type: 'text', required: true },
    { name: 'nameAr', label: labels.fields.studentNameAr, type: 'text', required: true },
    { name: 'dateOfBirth', label: labels.fields.dateOfBirth, type: 'date', required: true },
    { name: 'placeOfBirth', label: labels.fields.placeOfBirth, type: 'text', nullable: true },
    {
      name: 'gender',
      label: labels.fields.gender,
      type: 'select',
      required: true,
      options: Object.entries(labels.genders).map(([value, label]) => ({ value, label })),
    },
    { name: 'nationality', label: labels.fields.nationality, type: 'text', nullable: true },
    { name: 'phone', label: labels.fields.phone, type: 'text', nullable: true },
    { name: 'email', label: labels.fields.email, type: 'text', nullable: true },
    { name: 'address', label: labels.fields.address, type: 'textarea', nullable: true },
    { name: 'previousSchool', label: labels.fields.previousSchool, type: 'text', nullable: true },
    { name: 'guardianNameEn', label: labels.fields.guardianNameEn, type: 'text', required: true },
    { name: 'guardianNameAr', label: labels.fields.guardianNameAr, type: 'text', nullable: true },
    { name: 'guardianPhone', label: labels.fields.guardianPhone, type: 'text', required: true },
    { name: 'guardianEmail', label: labels.fields.guardianEmail, type: 'text', nullable: true },
    {
      name: 'guardianRelationship',
      label: labels.fields.guardianRelationship,
      type: 'text',
      nullable: true,
    },
    { name: 'notes', label: labels.fields.notes, type: 'textarea', nullable: true },
  ];
  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
          {labels.nav.students}
        </p>
        <h2 className="mt-1 text-2xl font-semibold text-ink">{labels.registerStudentTitle}</h2>
        <p className="mt-1 max-w-3xl text-sm text-ink/65">{labels.registerStudentSubtitle}</p>
      </header>
      {sectionOptions.length === 0 ? (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-900">
          <p>{labels.messages.noActiveSections}</p>
          {hasPermission(context, 'academic.section.view') ? (
            <Link
              className="mt-2 inline-block font-semibold text-brand"
              href={`/${locale}/admin/sections`}
            >
              {labels.actions.openSections}
            </Link>
          ) : null}
        </div>
      ) : (
        <AcademicForm
          endpoint="/api/v1/admin/students/register"
          method="POST"
          csrfToken={await getServerCsrfToken()}
          fields={fields}
          initial={{ enrollmentDate: new Date().toISOString().slice(0, 10), enrollmentType: 'NEW' }}
          labels={{
            save: labels.actions.save,
            saved: labels.messages.registered,
            actionFailed: labels.messages.actionFailed,
            select: labels.fields.section,
            none: labels.fields.allSections,
          }}
          submitLabel={labels.actions.registerStudent}
          onDoneHref={`/${locale}/admin/students`}
        />
      )}
    </div>
  );
}
