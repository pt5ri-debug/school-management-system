import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { listRegisters } from '@/lib/attendance/registers';
import { listExcuses } from '@/lib/attendance/excuses';
import { hasAnyPermission, hasPermission } from '@/lib/security/authorization';
import { getServerSession } from '@/lib/security/server-context';

export const dynamic = 'force-dynamic';
type PageProps = { params: Promise<{ locale: string }> };

export default async function AttendancePage({ params }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const dictionary = getDictionary(locale);
  const labels = dictionary.admin.attendance;
  if (!hasPermission(context, 'attendance.register.view')) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{labels.messages.forbidden}</p>
    );
  }
  const canViewExcuses = hasAnyPermission(context, [
    'attendance.excuse.submit',
    'attendance.excuse.review',
    'attendance.excuse.approve',
    'attendance.excuse.reject',
  ]);
  const [registers, excuses] = await Promise.all([
    listRegisters(context, { pageSize: 6 }),
    canViewExcuses ? listExcuses(context, { pageSize: 6 }) : Promise.resolve(null),
  ]);
  const cards = [
    {
      href: `/${locale}/admin/attendance/registers`,
      title: labels.registersTitle,
      text: labels.registersSubtitle,
    },
    ...(canViewExcuses
      ? [
          {
            href: `/${locale}/admin/attendance/excuses`,
            title: labels.excusesTitle,
            text: labels.excusesSubtitle,
          },
        ]
      : []),
    ...(hasPermission(context, 'attendance.report.view')
      ? [
          {
            href: `/${locale}/admin/attendance/reports`,
            title: labels.reportsTitle,
            text: labels.reportsSubtitle,
          },
        ]
      : []),
    ...(hasPermission(context, 'attendance.settings.manage')
      ? [
          {
            href: `/${locale}/admin/attendance/settings`,
            title: labels.settingsTitle,
            text: labels.settingsSubtitle,
          },
        ]
      : []),
    {
      href: `/${locale}/admin/attendance/notifications`,
      title: labels.notificationsTitle,
      text: labels.notificationsSubtitle,
    },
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

      <section className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-ink/10 bg-card p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-ink">{labels.registersTitle}</h3>
            <Link
              href={`/${locale}/admin/attendance/registers`}
              className="text-sm font-semibold text-brand"
            >
              {labels.actions.view}
            </Link>
          </div>
          <ul className="mt-4 divide-y divide-ink/5">
            {registers.items.map((register) => (
              <li key={register.id} className="py-3 text-sm">
                <Link
                  href={`/${locale}/admin/attendance/registers/${register.id}`}
                  className="flex flex-wrap items-center justify-between gap-2"
                >
                  <span>
                    <span className="block font-semibold text-ink">
                      {register.attendanceDate} ·{' '}
                      {locale === 'ar' ? register.sectionNameAr : register.sectionNameEn}
                    </span>
                    <span className="text-xs text-ink/55">
                      {locale === 'ar' ? register.branchNameAr : register.branchNameEn} ·{' '}
                      {labels.statuses[register.status] ?? register.status} ·{' '}
                      {register.recordedCount}/{register.expectedCount}
                    </span>
                  </span>
                  <span className="rounded-lg border border-ink/15 px-3 py-1.5 text-xs font-semibold text-ink/75">
                    {labels.actions.view}
                  </span>
                </Link>
              </li>
            ))}
            {registers.items.length === 0 ? (
              <li className="py-4 text-sm text-ink/55">{labels.fields.noData}</li>
            ) : null}
          </ul>
        </div>

        <div className="rounded-2xl border border-ink/10 bg-card p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-ink">{labels.excusesTitle}</h3>
            {canViewExcuses ? (
              <Link
                href={`/${locale}/admin/attendance/excuses`}
                className="text-sm font-semibold text-brand"
              >
                {labels.actions.view}
              </Link>
            ) : null}
          </div>
          <ul className="mt-4 divide-y divide-ink/5">
            {(excuses?.items ?? []).map((excuse) => (
              <li key={excuse.id} className="py-3 text-sm">
                <p className="font-semibold text-ink">
                  {locale === 'ar'
                    ? excuse.studentNameAr || excuse.studentNameEn
                    : excuse.studentNameEn}
                </p>
                <p className="text-xs text-ink/55">
                  {excuse.dateFrom} → {excuse.dateTo} ·{' '}
                  {labels.statuses[excuse.status] ?? excuse.status}
                </p>
              </li>
            ))}
            {(excuses?.items.length ?? 0) === 0 ? (
              <li className="py-4 text-sm text-ink/55">{labels.fields.noData}</li>
            ) : null}
          </ul>
        </div>
      </section>
    </div>
  );
}
