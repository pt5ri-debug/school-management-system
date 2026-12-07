import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { AttendanceNotificationReadButton } from '@/components/attendance/attendance-client';
import { listMyNotifications } from '@/lib/attendance/notifications';
import { getServerCsrfToken, getServerSession } from '@/lib/security/server-context';

export const dynamic = 'force-dynamic';
type PageProps = { params: Promise<{ locale: string }> };

export default async function AttendanceNotificationsPage({ params }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const dictionary = getDictionary(locale);
  const labels = dictionary.admin.attendance;
  const [page, csrfToken] = await Promise.all([
    listMyNotifications(context, { pageSize: 50 }),
    getServerCsrfToken(),
  ]);
  return (
    <div className="space-y-8">
      <header>
        <h2 className="text-2xl font-semibold text-ink">{labels.notificationsTitle}</h2>
        <p className="mt-1 max-w-4xl text-sm text-ink/65">{labels.notificationsSubtitle}</p>
      </header>
      <section className="space-y-3">
        {page.items.map((notification) => (
          <article
            key={notification.id}
            className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-ink/10 bg-card p-5"
          >
            <div>
              <h3 className="font-semibold text-ink">
                {locale === 'ar' ? notification.titleAr : notification.titleEn}
              </h3>
              <p className="mt-1 text-sm text-ink/70">
                {locale === 'ar' ? notification.bodyAr : notification.bodyEn}
              </p>
              <p className="mt-2 text-xs text-ink/45">
                {new Date(notification.createdAt).toLocaleString(locale)}
              </p>
            </div>
            {notification.status === 'UNREAD' ? (
              <AttendanceNotificationReadButton
                notificationId={notification.id}
                label={labels.actions.markRead}
                csrfToken={csrfToken}
              />
            ) : null}
          </article>
        ))}
        {page.items.length === 0 ? (
          <p className="rounded-2xl border border-ink/10 bg-card p-6 text-sm text-ink/55">
            {labels.fields.noData}
          </p>
        ) : null}
      </section>
    </div>
  );
}
