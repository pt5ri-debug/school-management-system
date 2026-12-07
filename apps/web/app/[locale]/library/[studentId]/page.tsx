import Link from 'next/link';
import { LIBRARY_PERMISSIONS } from '@/lib/library/constants';
import { requireLibraryPage } from '@/lib/library/page-auth';
import { getLinkedStudentLibrary } from '@/lib/library/visibility';
import { displayTitle, formatDate, statusTone } from '@/lib/library/page-utils';
import {
  LibraryPageHeader,
  LibraryTable,
  StatCard,
  StatusPill,
} from '@/components/library/library-ui';

export const dynamic = 'force-dynamic';

export default async function LinkedStudentLibraryPage({
  params,
}: {
  params: Promise<{ locale: string; studentId: string }>;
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
  const { studentId } = await params;
  const t = dictionary.admin.library;
  const data = await getLinkedStudentLibrary(context, studentId);

  return (
    <section className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <LibraryPageHeader
        title={`${t.portal.title} — ${locale === 'ar' ? (data.student.personProfile.nameAr ?? data.student.personProfile.nameEn) : data.student.personProfile.nameEn}`}
        subtitle={`${data.student.studentNumber} · ${locale === 'ar' ? data.student.branch.nameAr : data.student.branch.nameEn}`}
        actions={
          <Link
            href={`/${locale}/library`}
            className="rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700"
          >
            {t.actions.back}
          </Link>
        }
      />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard label={t.portal.activeLoans} value={data.summary.activeLoans} />
        <StatCard label={t.portal.overdue} value={data.summary.overdue} />
        <StatCard label={t.portal.reservations} value={data.summary.reservations} />
        <StatCard label={t.portal.incidents} value={data.summary.openIncidents} />
        <StatCard label={t.portal.charges} value={data.summary.pendingCharges} />
      </div>
      <div className="space-y-2">
        <h3 className="text-sm font-semibold text-slate-800">{t.portal.activeLoans}</h3>
        <LibraryTable
          columns={[t.labels.title, t.labels.loan, t.labels.dueAt, t.labels.status]}
          rows={data.activeLoans.map((loan) => [
            displayTitle(loan.copy.title, locale),
            loan.loanNumber,
            formatDate(loan.dueAt),
            <StatusPill key="status" label={t.statuses.loan.ACTIVE} tone="amber" />,
          ])}
          empty={t.messages.noLoans}
        />
      </div>
      <div className="space-y-2">
        <h3 className="text-sm font-semibold text-slate-800">{t.portal.reservations}</h3>
        <LibraryTable
          columns={[t.labels.title, t.labels.status, t.labels.date]}
          rows={data.reservations.map((reservation) => [
            displayTitle(reservation.title, locale),
            <StatusPill
              key="status"
              label={
                t.statuses.reservation[reservation.status as keyof typeof t.statuses.reservation] ??
                reservation.status
              }
              tone={statusTone(reservation.status)}
            />,
            formatDate(reservation.reservedAt),
          ])}
          empty={t.messages.noReservations}
        />
      </div>
      <div className="space-y-2">
        <h3 className="text-sm font-semibold text-slate-800">{t.portal.history}</h3>
        <LibraryTable
          columns={[t.labels.title, t.labels.date, t.labels.returnedAt, t.labels.status]}
          rows={data.history.map((loan) => [
            displayTitle(loan.copy.title, locale),
            formatDate(loan.borrowedAt),
            formatDate(loan.returnedAt),
            <StatusPill
              key="status"
              label={t.statuses.loan[loan.status as keyof typeof t.statuses.loan] ?? loan.status}
              tone={statusTone(loan.status)}
            />,
          ])}
          empty={t.messages.noLoans}
        />
      </div>
      <div className="space-y-2">
        <h3 className="text-sm font-semibold text-slate-800">{t.portal.charges}</h3>
        <LibraryTable
          columns={[t.labels.type, t.labels.amountMinor, t.labels.currencyCode, t.labels.status]}
          rows={data.charges.map((charge) => [
            charge.type,
            charge.amountMinor,
            charge.currencyCode,
            <StatusPill
              key="status"
              label={
                t.statuses.charge[charge.status as keyof typeof t.statuses.charge] ?? charge.status
              }
              tone={statusTone(charge.status)}
            />,
          ])}
          empty={t.messages.noCharges}
        />
      </div>
    </section>
  );
}
