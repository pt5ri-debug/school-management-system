import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { GuardianActions } from '@/components/admissions/guardian-actions';
import { getGuardian, listStudents } from '@/lib/admissions/people';
import { hasPermission } from '@/lib/security/authorization';
import { getServerCsrfToken, getServerSession } from '@/lib/security/server-context';

export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ locale: string; id: string }> };

export default async function GuardianDetailPage({ params }: PageProps) {
  const { locale, id } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const dictionary = getDictionary(locale);
  const labels = dictionary.admin.admissions;
  if (!hasPermission(context, 'guardian.view')) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{labels.messages.forbidden}</p>
    );
  }
  const guardian = await getGuardian(context, id);
  const studentsResult = hasPermission(context, 'student.profile.view')
    ? await listStudents(context, { pageSize: 100 })
    : { items: [] };
  const linkedIds = new Set(guardian.linkedStudents.map((student) => student.studentId));
  const studentOptions = studentsResult.items
    .filter((student) => !linkedIds.has(student.id))
    .map((student) => ({
      value: student.id,
      label: `${student.studentNumber} — ${locale === 'ar' ? student.nameAr : student.nameEn}`,
    }));
  const field = (label: string, value: string | null | undefined) => (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wide text-ink/45">{label}</dt>
      <dd className="mt-1 text-sm text-ink">{value || '—'}</dd>
    </div>
  );
  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
            {labels.guardiansTitle}
          </p>
          <h2 className="mt-1 text-2xl font-semibold text-ink">{guardian.guardianNumber}</h2>
          <p className="mt-1 text-sm text-ink/60">
            {locale === 'ar' ? guardian.nameAr || guardian.nameEn : guardian.nameEn}
          </p>
        </div>
        <Link
          className="rounded-lg border border-ink/15 px-3 py-1.5 text-sm font-semibold text-ink/75"
          href={`/${locale}/admin/guardians`}
        >
          {labels.actions.backToGuardians}
        </Link>
      </header>

      <section className="rounded-2xl border border-ink/10 bg-card p-5">
        <dl className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {field(labels.fields.guardianNumber, guardian.guardianNumber)}
          {field(labels.fields.nameEn, guardian.nameEn)}
          {field(labels.fields.nameAr, guardian.nameAr)}
          {field(labels.fields.phone, guardian.phone)}
          {field(labels.fields.email, guardian.email)}
          {field(labels.fields.address, guardian.address)}
          {field(labels.fields.occupation, guardian.occupation)}
          {field(
            labels.fields.status,
            guardian.isActive ? labels.fields.active : labels.statuses.INACTIVE,
          )}
        </dl>
      </section>

      <GuardianActions
        locale={locale}
        guardianId={guardian.id}
        linkedStudents={guardian.linkedStudents}
        studentOptions={studentOptions}
        csrfToken={await getServerCsrfToken()}
        labels={labels}
        canManage={hasPermission(context, 'guardian.manage')}
      />
    </div>
  );
}
