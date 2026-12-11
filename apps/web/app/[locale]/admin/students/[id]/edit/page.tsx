import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import {
  StudentRegistrationForm,
  type StudentRegistrationSectionOption,
} from '@/components/admissions/student-registration-form';
import { listSections } from '@/lib/academic/service';
import { getStudent } from '@/lib/admissions/people';
import { hasPermission } from '@/lib/security/authorization';
import { getServerCsrfToken, getServerSession } from '@/lib/security/server-context';

export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ locale: string; id: string }> };

async function loadSections(context: NonNullable<Awaited<ReturnType<typeof getServerSession>>>) {
  const items = [];
  let page = 1;
  for (;;) {
    const result = await listSections(context, { status: 'ACTIVE', pageSize: 100, page });
    items.push(...result.items);
    if (page >= result.totalPages || page >= 20) break;
    page += 1;
  }
  return items;
}

export default async function EditStudentPage({ params }: PageProps) {
  const { locale, id } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const dictionary = getDictionary(locale);
  const labels = dictionary.admin.admissions;
  if (!hasPermission(context, 'student.profile.update')) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{labels.messages.forbidden}</p>
    );
  }
  const student = await getStudent(context, id);
  const sections = hasPermission(context, 'academic.section.view')
    ? await loadSections(context)
    : [];
  const sectionOptions: StudentRegistrationSectionOption[] = sections.map((section) => ({
    id: section.id,
    gradeId: section.gradeId,
    gradeLabel: locale === 'ar' ? section.gradeNameAr : section.gradeNameEn,
    sectionLabel: locale === 'ar' ? section.nameAr : section.nameEn,
    branchLabel: locale === 'ar' ? section.branchNameAr : section.branchNameEn,
    academicYearLabel: section.academicYearName,
    capacity: section.capacity,
    enrolledCount: section.enrolledCount,
  }));
  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
          {labels.nav.students}
        </p>
        <h2 className="mt-1 text-2xl font-semibold text-ink">{student.studentNumber}</h2>
        <p className="mt-1 max-w-3xl text-sm text-ink/65">
          {locale === 'ar' ? student.nameAr : student.nameEn}
        </p>
      </header>
      <StudentRegistrationForm
        locale={locale}
        mode="edit"
        endpoint={`/api/v1/admin/students/${student.id}`}
        csrfToken={await getServerCsrfToken()}
        sections={sectionOptions}
        initial={student}
      />
    </div>
  );
}
