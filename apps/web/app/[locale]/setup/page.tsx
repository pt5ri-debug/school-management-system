import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { SetupForm } from '@/components/setup-form';
import { getEnvironment } from '@/lib/env';
import { countUsers } from '@/lib/security/bootstrap';

export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  return { title: getDictionary(locale).auth.setupTitle };
}

export default async function SetupPage({ params }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  if ((await countUsers()) > 0) redirect(`/${locale}/login`);
  const dictionary = getDictionary(locale);
  const setupConfigured = Boolean(getEnvironment().BOOTSTRAP_TOKEN);

  return (
    <section className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <div className="rounded-2xl border border-ink/10 bg-card p-8 shadow-sm">
        <h1 className="text-2xl font-semibold text-ink">{dictionary.auth.setupTitle}</h1>
        <p className="mt-2 text-sm leading-6 text-ink/65">{dictionary.auth.setupDescription}</p>
        {!setupConfigured ? (
          <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
            {dictionary.auth.setupDisabled}
          </p>
        ) : null}
        <div className="mt-6">
          <SetupForm locale={locale} labels={dictionary.auth} />
        </div>
      </div>
    </section>
  );
}
