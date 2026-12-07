import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { listLinkedStudents } from '@/lib/attendance/visibility';
import { hasPermission } from '@/lib/security/authorization';
import { getServerSession } from '@/lib/security/server-context';

export const dynamic = 'force-dynamic';

export default async function PortalFinancePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) redirect(`/${locale}/login`);
  const dictionary = getDictionary(locale);
  if (!hasPermission(context, 'finance.portal.view')) {
    return (
      <p className="mx-auto max-w-3xl px-4 py-10 text-sm text-amber-900">
        {dictionary.admin.finance.messages.forbidden}
      </p>
    );
  }
  const students = await listLinkedStudents(context);
  return (
    <section className="mx-auto max-w-3xl space-y-4 px-4 py-10">
      <h1 className="text-2xl font-semibold text-ink">{dictionary.admin.finance.nav.account}</h1>
      <p className="text-sm text-ink/65">{dictionary.admin.finance.messages.localOnly}</p>
      {students.length === 0 ? (
        <p className="text-sm text-ink/60">{dictionary.admin.finance.messages.noData}</p>
      ) : (
        <ul className="space-y-2">
          {students.map((student) => (
            <li key={student.studentId}>
              <Link
                href={`/${locale}/portal/finance/${student.studentId}`}
                className="block rounded-xl border border-ink/10 bg-white p-4 hover:border-brand/30"
              >
                <strong>{locale === 'ar' ? student.nameAr : student.nameEn}</strong>
                <span className="ms-2 text-sm text-ink/60">
                  {student.studentNumber} —{' '}
                  {locale === 'ar' ? student.branchNameAr : student.branchNameEn}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
