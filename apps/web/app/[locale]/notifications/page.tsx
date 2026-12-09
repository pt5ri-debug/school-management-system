import { notFound, redirect } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { getServerCsrfToken, getServerSession } from '@/lib/security/server-context';
import { NotificationCenter } from '@/components/communications/notification-center';

export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ locale: string }> };

export default async function NotificationsPage({ params }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) redirect(`/${locale}/login`);
  const dictionary = getDictionary(locale);
  return (
    <NotificationCenter
      locale={locale}
      labels={dictionary.admin.communications}
      csrfToken={(await getServerCsrfToken()) ?? ''}
    />
  );
}
