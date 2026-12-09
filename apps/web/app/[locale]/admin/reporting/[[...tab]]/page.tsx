import { notFound, redirect } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { ReportingAdminShell } from '@/components/reporting/reporting-admin-shell';
import { hasAnyPermission } from '@/lib/security/authorization';
import { getServerCsrfToken, getServerSession } from '@/lib/security/server-context';
import { REPORTING_ADMIN_PERMISSIONS } from '@/lib/reporting/constants';

export const dynamic = 'force-dynamic';

const TABS = [
  'overview',
  'catalog',
  'custom',
  'saved',
  'schedules',
  'runs',
  'quality',
  'audit',
] as const;
type Tab = (typeof TABS)[number];

function isTab(value: string | undefined): value is Tab {
  return value !== undefined && (TABS as readonly string[]).includes(value);
}

export default async function ReportingPage({
  params,
}: {
  params: Promise<{ locale: string; tab?: string[] }>;
}) {
  const { locale, tab } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) redirect(`/${locale}/login`);
  if (!hasAnyPermission(context, [...REPORTING_ADMIN_PERMISSIONS])) notFound();
  const initialTab: Tab = isTab(tab?.[0]) ? tab[0] : 'overview';
  return (
    <ReportingAdminShell
      locale={locale}
      labels={getDictionary(locale).admin.reporting}
      csrfToken={(await getServerCsrfToken()) ?? ''}
      initialTab={initialTab}
    />
  );
}
