import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { hasPermission } from '@/lib/security/authorization';
import { getServerSession } from '@/lib/security/server-context';
import { TRANSPORTATION_PERMISSIONS } from '@/lib/transportation/constants';
import { listLinkedStudentTransportation } from '@/lib/transportation/visibility';

export const dynamic = 'force-dynamic';

export default async function TransportationPortalPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) redirect(`/${locale}/login`);
  const dictionary = getDictionary(locale);
  const t = dictionary.admin.transportation;
  if (!hasPermission(context, TRANSPORTATION_PERMISSIONS.portalView)) {
    return <p className="p-6 text-sm text-rose-700">{t.errors.forbidden}</p>;
  }
  const subscriptions = await listLinkedStudentTransportation(context);
  return (
    <section className="mx-auto max-w-5xl space-y-6 px-4 py-10 sm:px-6">
      <div>
        <h1 className="text-3xl font-semibold text-slate-900">{t.portal.title}</h1>
        <p className="mt-2 text-sm text-slate-600">{t.portal.subtitle}</p>
      </div>
      {subscriptions.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 p-6 text-sm text-slate-600">
          {t.portal.noSubscription}
        </p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {subscriptions.map((subscription) => (
            <Link
              key={subscription.id}
              href={`/${locale}/transportation/${subscription.studentId}`}
              className="rounded-xl border border-slate-200 bg-white p-5 hover:border-slate-400"
            >
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {subscription.student.studentNumber}
              </p>
              <h2 className="mt-1 text-lg font-semibold text-slate-900">
                {locale === 'ar'
                  ? (subscription.student.personProfile.nameAr ??
                    subscription.student.personProfile.nameEn)
                  : subscription.student.personProfile.nameEn}
              </h2>
              <dl className="mt-3 space-y-1 text-sm text-slate-600">
                <div>
                  <dt className="inline font-medium">{t.portal.route}: </dt>
                  <dd className="inline">{subscription.route.nameEn}</dd>
                </div>
                <div>
                  <dt className="inline font-medium">{t.portal.stop}: </dt>
                  <dd className="inline">
                    {subscription.pickupStop.nameEn} → {subscription.dropoffStop.nameEn}
                  </dd>
                </div>
                <div>
                  <dt className="inline font-medium">{t.portal.period}: </dt>
                  <dd className="inline">{subscription.servicePeriod}</dd>
                </div>
                <div>
                  <dt className="inline font-medium">{t.portal.status}: </dt>
                  <dd className="inline">{subscription.status}</dd>
                </div>
              </dl>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
