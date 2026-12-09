import { notFound, redirect } from 'next/navigation';
import { isLocale } from '@sms/i18n';
import { DocumentsShell } from '@/components/documents/documents-shell';
import { hasAnyPermission } from '@/lib/security/authorization';
import { getServerCsrfToken, getServerSession } from '@/lib/security/server-context';
import { DOCUMENT_ADMIN_PERMISSIONS } from '@/lib/documents/constants';

export async function DocumentsAdminPage({
  locale,
  initialTab,
  documentId,
}: {
  locale: string;
  initialTab:
    'overview' | 'register' | 'new' | 'categories' | 'settings' | 'retention' | 'audit' | 'detail';
  documentId?: string;
}) {
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) redirect(`/${locale}/login`);
  if (!hasAnyPermission(context, [...DOCUMENT_ADMIN_PERMISSIONS])) notFound();
  return (
    <DocumentsShell
      locale={locale}
      csrfToken={(await getServerCsrfToken()) ?? ''}
      initialTab={initialTab}
      documentId={documentId}
    />
  );
}
