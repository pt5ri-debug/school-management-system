import 'server-only';
import { notFound, redirect } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { hasAnyPermission } from '@/lib/security/authorization';
import { getServerCsrfToken, getServerSession } from '@/lib/security/server-context';

export async function requireCommunicationsPage(
  params: Promise<{ locale: string }>,
  permissions: readonly string[],
  query?: Promise<Record<string, string | string[] | undefined>>,
) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) redirect(`/${locale}/login`);
  const dictionary = getDictionary(locale);
  if (!hasAnyPermission(context, permissions)) {
    return { allowed: false as const, locale, context, dictionary, csrfToken: null, query: {} };
  }
  return {
    allowed: true as const,
    locale,
    context,
    dictionary,
    csrfToken: await getServerCsrfToken(),
    query: (await query) ?? {},
  };
}

export function firstQuery(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? '') : (value ?? '');
}
