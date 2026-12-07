import Link from 'next/link';
import { LIBRARY_PERMISSIONS } from '@/lib/library/constants';
import { requireLibraryPage } from '@/lib/library/page-auth';
import { listLinkedStudentLibrary } from '@/lib/library/visibility';
import { displayTitle, formatDate } from '@/lib/library/page-utils';
import { LibraryPageHeader, LibraryTable, StatCard } from '@/components/library/library-ui';

export const dynamic = 'force-dynamic';

export default async function LinkedStudentsLibraryPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const auth = await requireLibraryPage(params, [
    LIBRARY_PERMISSIONS.portalView,
    LIBRARY_PERMISSIONS.loansView,
  ]);
  if (!auth.allowed)
    return (
      <p className="p-6 text-sm text-rose-700">
        {auth.dictionary.admin.library.messages.forbidden}
      </p>
    );
  const { locale, dictionary, context } = auth;
  const t = dictionary.admin.library;
  const rows = await listLinkedStudentLibrary(context);

  return (
    <section className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <LibraryPageHeader title={t.portal.title} subtitle={t.portal.subtitle} />
      {rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 p-6 text-sm text-slate-500">
          {t.portal.noLinkedStudents}
        </p>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map(({ student, borrower }) => (
          <Link
            key={student.studentId}
            href={`/${locale}/library/${student.studentId}`}
            className="rounded-xl border border-slate-200 bg-white p-4 hover:border-slate-400"
          >
            <p className="font-semibold text-slate-900">
              {locale === 'ar' ? (student.nameAr ?? student.nameEn) : student.nameEn}
            </p>
            <p className="text-xs text-slate-500">{student.studentNumber}</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <StatCard label={t.portal.activeLoans} value={borrower?.loans.length ?? 0} />
              <StatCard label={t.portal.reservations} value={borrower?.reservations.length ?? 0} />
            </div>
          </Link>
        ))}
      </div>
      {rows.map(({ student, borrower }) =>
        borrower && borrower.loans.length > 0 ? (
          <div key={student.studentId} className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-800">
              {student.studentNumber} — {t.portal.activeLoans}
            </h3>
            <LibraryTable
              columns={[t.labels.title, t.labels.dueAt, t.labels.status]}
              rows={borrower.loans.map((loan) => [
                displayTitle(loan.copy.title, locale),
                formatDate(loan.dueAt),
                t.statuses.loan.ACTIVE,
              ])}
              empty={t.messages.noLoans}
            />
          </div>
        ) : null,
      )}
    </section>
  );
}
