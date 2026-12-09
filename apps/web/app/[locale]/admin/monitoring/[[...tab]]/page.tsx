import { notFound, redirect } from 'next/navigation';
import { isLocale, monitoringAr, monitoringEn } from '@sms/i18n';
import { MonitoringShell } from '@/components/monitoring/monitoring-shell';
import { hasAnyPermission, hasPermission } from '@/lib/security/authorization';
import { getServerCsrfToken, getServerSession } from '@/lib/security/server-context';
import { MONITORING_ADMIN_PERMISSIONS, MONITORING_PERMISSIONS } from '@/lib/monitoring/constants';

export const dynamic = 'force-dynamic';

const TAB_MAP: Record<string, string> = {
  '': 'overview',
  overview: 'overview',
  health: 'health',
  performance: 'performance',
  errors: 'errors',
  'security-events': 'security',
  security: 'security',
  'audit-log': 'audit',
  audit: 'audit',
  backups: 'backups',
  storage: 'storage',
  database: 'database',
  alerts: 'alerts',
  diagnostics: 'diagnostics',
  maintenance: 'maintenance',
  settings: 'settings',
};

export default async function Page({
  params,
}: {
  params: Promise<{ locale: string; tab?: string[] }>;
}) {
  const { locale, tab } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) redirect(`/${locale}/login`);
  if (!hasAnyPermission(context, [...MONITORING_ADMIN_PERMISSIONS])) notFound();

  const can = (code: string) => hasPermission(context, code);
  const allowedTabs = [
    ...(can(MONITORING_PERMISSIONS.dashboardView) && can(MONITORING_PERMISSIONS.healthView)
      ? ['overview']
      : []),
    ...(can(MONITORING_PERMISSIONS.healthView) ? ['health'] : []),
    ...(can(MONITORING_PERMISSIONS.performanceView) ? ['performance'] : []),
    ...(can(MONITORING_PERMISSIONS.errorsView) ? ['errors'] : []),
    ...(can(MONITORING_PERMISSIONS.securityView) ? ['security'] : []),
    ...(can(MONITORING_PERMISSIONS.auditView) ? ['audit'] : []),
    ...(can(MONITORING_PERMISSIONS.backupView) ? ['backups'] : []),
    ...(can(MONITORING_PERMISSIONS.storageView) ? ['storage'] : []),
    ...(can(MONITORING_PERMISSIONS.databaseView) ? ['database'] : []),
    ...(can(MONITORING_PERMISSIONS.alertsView) ? ['alerts'] : []),
    ...(can(MONITORING_PERMISSIONS.diagnosticsGenerate) ? ['diagnostics'] : []),
    ...(can(MONITORING_PERMISSIONS.maintenanceManage) ? ['maintenance'] : []),
    ...(can(MONITORING_PERMISSIONS.configManage) ? ['settings'] : []),
  ];
  const segment = tab?.[0] ?? '';
  const initialTab = TAB_MAP[segment];
  if (!initialTab) notFound();
  if (!allowedTabs.includes(initialTab)) {
    if (segment === '' || segment === 'overview') {
      redirect(`/${locale}/admin/monitoring/${allowedTabs[0] ?? 'health'}`);
    }
    notFound();
  }
  return (
    <MonitoringShell
      labels={locale === 'ar' ? monitoringAr : monitoringEn}
      csrfToken={(await getServerCsrfToken()) ?? ''}
      initialTab={initialTab}
      allowedTabs={allowedTabs}
    />
  );
}
