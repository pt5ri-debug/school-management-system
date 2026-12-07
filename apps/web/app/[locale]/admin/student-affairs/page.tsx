import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { listStudentAffairsRecords } from '@/lib/student-affairs/records';
import { getReportOverview } from '@/lib/student-affairs/reports';
import { hasPermission } from '@/lib/security/authorization';
import { getServerSession } from '@/lib/security/server-context';

export const dynamic = 'force-dynamic';
type PageProps = { params: Promise<{ locale: string }> };

export default async function StudentAffairsPage({ params }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const dictionary = getDictionary(locale);
  const labels = dictionary.admin.studentAffairs;
  if (!hasPermission(context, 'student-affairs.record.view')) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{labels.messages.forbidden}</p>
    );
  }
  const [recent, report] = await Promise.all([
    listStudentAffairsRecords(context, { pageSize: 8 }),
    hasPermission(context, 'student-affairs.report.view')
      ? getReportOverview(context, {})
      : Promise.resolve(null),
  ]);
  const cards = [
    {
      href: `/${locale}/admin/student-affairs/records`,
      title: labels.recordsTitle,
      text: labels.recordsSubtitle,
    },
    ...(hasPermission(context, 'student-affairs.request.view')
      ? [
          {
            href: `/${locale}/admin/student-affairs/requests`,
            title: labels.requestsTitle,
            text: labels.requestsSubtitle,
          },
        ]
      : []),
    {
      href: `/${locale}/admin/student-affairs/transfers`,
      title: labels.transfersTitle,
      text: labels.transfersSubtitle,
    },
    {
      href: `/${locale}/admin/student-affairs/withdrawals`,
      title: labels.withdrawalsTitle,
      text: labels.withdrawalsSubtitle,
    },
    {
      href: `/${locale}/admin/student-affairs/readmissions`,
      title: labels.readmissionsTitle,
      text: labels.readmissionsSubtitle,
    },
    ...(hasPermission(context, 'student-affairs.document.issue')
      ? [
          {
            href: `/${locale}/admin/student-affairs/certificates`,
            title: labels.certificatesTitle,
            text: labels.certificatesSubtitle,
          },
        ]
      : []),
    ...(hasPermission(context, 'student-affairs.note.view')
      ? [
          {
            href: `/${locale}/admin/student-affairs/notes`,
            title: labels.notesTitle,
            text: labels.notesSubtitle,
          },
        ]
      : []),
    ...(hasPermission(context, 'student-affairs.report.view')
      ? [
          {
            href: `/${locale}/admin/student-affairs/reports`,
            title: labels.reportsTitle,
            text: labels.reportsSubtitle,
          },
        ]
      : []),
  ];
  return (
    <div className="space-y-8">
      <header>
        <h2 className="text-2xl font-semibold text-ink">{labels.title}</h2>
        <p className="mt-1 max-w-4xl text-sm text-ink/65">{labels.subtitle}</p>
        <p className="mt-2 max-w-4xl rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
          {labels.messages.localOnly}
        </p>
      </header>

      {report ? (
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-ink/10 bg-card p-5">
            <p className="text-xs uppercase tracking-wide text-ink/45">
              {labels.fields.totalStudents}
            </p>
            <p className="mt-2 text-3xl font-semibold text-ink">{report.students.total}</p>
          </div>
          <div className="rounded-2xl border border-ink/10 bg-card p-5">
            <p className="text-xs uppercase tracking-wide text-ink/45">
              {labels.fields.pendingRequests}
            </p>
            <p className="mt-2 text-3xl font-semibold text-ink">{report.requests.pending}</p>
          </div>
          <div className="rounded-2xl border border-ink/10 bg-card p-5">
            <p className="text-xs uppercase tracking-wide text-ink/45">
              {labels.fields.overdueRequests}
            </p>
            <p className="mt-2 text-3xl font-semibold text-ink">{report.requests.overdue}</p>
          </div>
          <div className="rounded-2xl border border-ink/10 bg-card p-5">
            <p className="text-xs uppercase tracking-wide text-ink/45">
              {labels.certificatesTitle}
            </p>
            <p className="mt-2 text-3xl font-semibold text-ink">
              {report.activity.documentsIssued}
            </p>
          </div>
        </section>
      ) : null}

      <section className="grid gap-4 md:grid-cols-2">
        {cards.map((card) => (
          <Link
            key={card.href}
            href={card.href}
            className="rounded-2xl border border-ink/10 bg-card p-5 transition hover:border-brand/30"
          >
            <h3 className="text-lg font-semibold text-ink">{card.title}</h3>
            <p className="mt-2 text-sm text-ink/65">{card.text}</p>
          </Link>
        ))}
      </section>

      <section className="rounded-2xl border border-ink/10 bg-card p-5">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold text-ink">{labels.recordsTitle}</h3>
          <Link
            href={`/${locale}/admin/student-affairs/records`}
            className="text-sm font-semibold text-brand"
          >
            {labels.actions.viewRecord}
          </Link>
        </div>
        <ul className="mt-4 divide-y divide-ink/5">
          {recent.items.map((record) => (
            <li
              key={record.id}
              className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
            >
              <div>
                <p className="font-semibold text-ink">
                  {locale === 'ar' ? record.nameAr || record.nameEn : record.nameEn}
                </p>
                <p className="text-xs text-ink/55">
                  {record.studentNumber} ·{' '}
                  {locale === 'ar' ? record.branchNameAr : record.branchNameEn}
                </p>
              </div>
              <Link
                href={`/${locale}/admin/student-affairs/records/${record.id}`}
                className="rounded-lg border border-ink/15 px-3 py-1.5 text-xs font-semibold text-ink/75"
              >
                {labels.actions.viewRecord}
              </Link>
            </li>
          ))}
          {recent.items.length === 0 ? (
            <li className="py-4 text-sm text-ink/55">{labels.fields.noData}</li>
          ) : null}
        </ul>
      </section>
    </div>
  );
}
