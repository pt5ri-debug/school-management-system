import { notFound, redirect } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { hasPermission } from '@/lib/security/authorization';
import { getServerSession } from '@/lib/security/server-context';
import { TRANSPORTATION_PERMISSIONS } from '@/lib/transportation/constants';
import { getLinkedStudentTransportation } from '@/lib/transportation/visibility';
import { uuidSchema } from '@sms/validation';

export const dynamic = 'force-dynamic';

export default async function TransportationPortalStudentPage({
  params,
}: {
  params: Promise<{ locale: string; studentId: string }>;
}) {
  const { locale, studentId } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) redirect(`/${locale}/login`);
  const dictionary = getDictionary(locale);
  const t = dictionary.admin.transportation;
  if (!hasPermission(context, TRANSPORTATION_PERMISSIONS.portalView)) {
    return <p className="p-6 text-sm text-rose-700">{t.errors.forbidden}</p>;
  }
  let data;
  try {
    data = await getLinkedStudentTransportation(context, uuidSchema.parse(studentId));
  } catch {
    return <p className="p-6 text-sm text-rose-700">{t.portal.notFound}</p>;
  }
  return (
    <section className="mx-auto max-w-5xl space-y-6 px-4 py-10 sm:px-6">
      <div>
        <h1 className="text-3xl font-semibold text-slate-900">
          {locale === 'ar' ? (data.student.nameAr ?? data.student.nameEn) : data.student.nameEn}
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          {data.student.studentNumber} ·{' '}
          {locale === 'ar' ? data.student.branchNameAr : data.student.branchNameEn}
        </p>
      </div>
      <div className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">{t.portal.route}</h2>
        {data.subscriptions.length === 0 ? (
          <p className="text-sm text-slate-600">{t.portal.noSubscription}</p>
        ) : (
          data.subscriptions.map((subscription) => (
            <div
              key={subscription.id}
              className="rounded-xl border border-slate-200 bg-white p-4 text-sm"
            >
              <p className="font-semibold text-slate-900">{subscription.route.nameEn}</p>
              <p className="mt-1 text-slate-600">
                {t.portal.stop}: {subscription.pickupStop.nameEn} →{' '}
                {subscription.dropoffStop.nameEn}
              </p>
              <p className="text-slate-600">
                {t.portal.period}: {subscription.servicePeriod} · {t.portal.status}:{' '}
                {subscription.status}
              </p>
            </div>
          ))
        )}
      </div>
      <div className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">{t.portal.recentTrips}</h2>
        {data.trips.length === 0 ? (
          <p className="text-sm text-slate-600">{t.portal.noTrips}</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="min-w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2">{t.common.date}</th>
                  <th className="px-3 py-2">{t.portal.route}</th>
                  <th className="px-3 py-2">{t.portal.status}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.trips.map((trip) => (
                  <tr key={trip.id}>
                    <td className="px-3 py-2">{trip.serviceDate.toISOString().slice(0, 10)}</td>
                    <td className="px-3 py-2">{trip.route.nameEn}</td>
                    <td className="px-3 py-2">{trip.students[0]?.status ?? trip.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <div className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">{t.portal.incidents}</h2>
        {data.incidents.length === 0 ? (
          <p className="text-sm text-slate-600">{t.portal.noIncidents}</p>
        ) : (
          data.incidents.map((incident) => (
            <div
              key={incident.id}
              className="rounded-xl border border-slate-200 bg-white p-4 text-sm"
            >
              <p className="font-semibold text-slate-900">
                {incident.reference} · {incident.type} · {incident.severity}
              </p>
              <p className="mt-1 text-slate-600">{incident.description}</p>
              {incident.resolution ? (
                <p className="mt-1 text-slate-600">{incident.resolution}</p>
              ) : null}
            </div>
          ))
        )}
      </div>
    </section>
  );
}
