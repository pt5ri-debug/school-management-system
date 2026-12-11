import { notFound, redirect } from 'next/navigation';
import { isLocale, settingsAr, settingsEn } from '@sms/i18n';
import { SettingsShell } from '@/components/settings/settings-shell';
import { hasAnyPermission, hasPermission } from '@/lib/security/authorization';
import { getServerCsrfToken, getServerSession } from '@/lib/security/server-context';
import { SETTINGS_ADMIN_PERMISSIONS } from '@/lib/settings/constants';

export const dynamic = 'force-dynamic';

const TAB_MAP: Record<string, string> = {
  '': 'dashboard',
  dashboard: 'dashboard',
  organization: 'organization',
  branding: 'branding',
  branches: 'branches',
  localization: 'localization',
  languages: 'localization',
  translations: 'translations',
  regional: 'regional',
  currency: 'currency',
  numbering: 'numbering',
  'reference-data': 'reference',
  reference: 'reference',
  modules: 'modules',
  'module-settings': 'modules',
  printing: 'printing',
  security: 'security',
  backup: 'backup',
  history: 'history',
  preferences: 'preferences',
  import: 'importExport',
  export: 'importExport',
  'import-export': 'importExport',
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
  if (!hasAnyPermission(context, [...SETTINGS_ADMIN_PERMISSIONS])) notFound();
  const segment = tab?.[0] ?? '';
  const initialTab = TAB_MAP[segment];
  if (!initialTab) notFound();
  const can = (code: string) => hasPermission(context, code);
  const allowedTabs = [
    ...(can('settings.dashboard.view') ? ['dashboard'] : []),
    ...(can('settings.organization.view') ||
    can('settings.organization.edit') ||
    can('settings.branding.manage') ||
    can('settings.language.manage') ||
    can('settings.regional.manage') ||
    can('settings.printing.manage')
      ? ['organization']
      : []),
    ...(can('settings.branding.manage') ? ['branding'] : []),
    ...(can('settings.branch.view') ||
    can('settings.branch.edit') ||
    can('settings.branding.manage')
      ? ['branches']
      : []),
    ...(can('settings.organization.view') ||
    can('settings.language.manage') ||
    can('settings.translation.manage')
      ? ['localization']
      : []),
    ...(can('settings.translation.manage') ? ['translations'] : []),
    ...(can('settings.regional.manage') ? ['regional'] : []),
    ...(can('settings.currency.manage') ? ['currency'] : []),
    ...(can('settings.numbering.view') || can('settings.numbering.manage') ? ['numbering'] : []),
    ...(can('settings.reference.view') || can('settings.reference.manage') ? ['reference'] : []),
    ...(can('settings.module.view') ? ['modules'] : []),
    ...(can('settings.printing.manage') ? ['printing'] : []),
    ...(can('settings.security.view') ? ['security'] : []),
    ...(can('settings.backup.view') || can('settings.backup.manage') ? ['backup'] : []),
    ...(can('settings.history.view') ? ['history'] : []),
    'preferences',
    ...(can('settings.import') || can('settings.export') ? ['importExport'] : []),
  ];
  if (!allowedTabs.includes(initialTab)) {
    if (segment === '' || segment === 'dashboard') {
      redirect(`/${locale}/admin/settings/${allowedTabs[0] ?? 'preferences'}`);
    }
    notFound();
  }
  return (
    <SettingsShell
      labels={locale === 'ar' ? settingsAr : settingsEn}
      locale={locale}
      csrfToken={(await getServerCsrfToken()) ?? ''}
      initialTab={initialTab as never}
      allowedTabs={allowedTabs}
    />
  );
}
