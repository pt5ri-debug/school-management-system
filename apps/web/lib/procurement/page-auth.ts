import 'server-only';
import { notFound, redirect } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { hasAnyPermission } from '../security/authorization';
import { getServerCsrfToken, getServerSession } from '../security/server-context';

export async function requireProcurementPage(
  params: Promise<{ locale: string }>,
  permissions: readonly string[],
) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) redirect(`/${locale}/login`);
  const dictionary = getDictionary(locale);
  if (!hasAnyPermission(context, permissions)) {
    return { allowed: false as const, locale, context, dictionary, csrfToken: null };
  }
  return {
    allowed: true as const,
    locale,
    context,
    dictionary,
    csrfToken: await getServerCsrfToken(),
  };
}
