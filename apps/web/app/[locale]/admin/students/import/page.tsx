import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { StudentImportWorkspace } from '@/components/admissions/student-import-workspace';
import { listAcademicYears, listBranches } from '@/lib/academic/service';
import { listStudentImportBatches } from '@/lib/admissions/import';
import { buildImportAcademicYearOptions } from '@/lib/admissions/import-options';
import { hasPermission } from '@/lib/security/authorization';
import { getServerCsrfToken, getServerSession } from '@/lib/security/server-context';

export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ locale: string }> };

export default async function StudentImportPage({ params }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const dictionary = getDictionary(locale);
  const labels = dictionary.admin.admissions;
  const allowed =
    hasPermission(context, 'student.profile.create') &&
    hasPermission(context, 'student.profile.view') &&
    hasPermission(context, 'enrollment.create') &&
    hasPermission(context, 'guardian.manage');
  if (!allowed) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{labels.messages.forbidden}</p>
    );
  }
  const branches = hasPermission(context, 'branch.view')
    ? (await listBranches(context))
        .filter((branch) => branch.isActive)
        .map((branch) => ({
          value: branch.id,
          label: locale === 'ar' ? branch.nameAr : branch.nameEn,
        }))
    : [];
  const canViewAcademicYears = hasPermission(context, 'academic.year.view');
  const academicYears = canViewAcademicYears
    ? buildImportAcademicYearOptions(await listAcademicYears(context), locale)
    : [];
  const canForceImport = hasPermission(context, 'student.import.force');
  const history = await listStudentImportBatches(context, { pageSize: 10 });
  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
          {labels.nav.students}
        </p>
        <h2 className="mt-1 text-2xl font-semibold text-ink">
          {locale === 'ar' ? 'استيراد تسجيل الطلاب' : 'Student registration import'}
        </h2>
      </header>
      <StudentImportWorkspace
        locale={locale}
        csrfToken={await getServerCsrfToken()}
        branches={branches}
        academicYears={academicYears}
        canViewAcademicYears={canViewAcademicYears}
        canForceImport={canForceImport}
        history={history.items}
      />
    </div>
  );
}
