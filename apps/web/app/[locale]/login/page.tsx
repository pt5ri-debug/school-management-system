import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { LoginForm } from '@/components/login-form';
import { getServerSession } from '@/lib/security/server-context';

export const dynamic = 'force-dynamic';

type PageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ setup?: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const dictionary = getDictionary(locale);
  return { title: dictionary.auth.loginTitle };
}

export default async function LoginPage({ params, searchParams }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const session = await getServerSession();
  if (session) redirect(`/${locale}/admin`);
  const dictionary = getDictionary(locale);
  const { setup } = await searchParams;

  return (
    <section className="mx-auto max-w-xl px-4 py-16 sm:px-6">
      <div className="rounded-2xl border border-ink/10 bg-card p-8 shadow-sm">
        <h1 className="text-2xl font-semibold text-ink">{dictionary.auth.loginTitle}</h1>
        <p className="mt-2 text-sm leading-6 text-ink/65">{dictionary.auth.loginDescription}</p>
        {setup === '1' ? (
          <p className="mt-4 rounded-lg bg-green-50 p-3 text-sm text-green-800">
            {dictionary.auth.setupComplete}
          </p>
        ) : null}
        <div className="mt-6">
          <LoginForm locale={locale} labels={dictionary.auth} />
        </div>
        <p className="mt-5 text-xs text-ink/55">
          <Link href={`/${locale}/setup`} className="underline">
            {dictionary.auth.setupLink}
          </Link>
        </p>
      </div>
    </section>
  );
}
