import type { Metadata, Viewport } from 'next';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { getDictionary, getDirection, isLocale, LOCALES } from '@sms/i18n';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import '../globals.css';

type LocaleParams = {
  params: Promise<{ locale: string }>;
};

type LocaleLayoutProps = LocaleParams & {
  children: ReactNode;
};

export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}

export const dynamicParams = false;

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) {
    return {};
  }

  const dictionary = getDictionary(locale);
  return {
    title: {
      default: dictionary.common.appName,
      template: `%s · ${dictionary.common.appName}`,
    },
    description: dictionary.home.description,
    alternates: {
      languages: {
        ar: '/ar',
        en: '/en',
      },
    },
  };
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#0f2a2e',
};

export default async function LocaleLayout({ children, params }: LocaleLayoutProps) {
  const { locale } = await params;
  if (!isLocale(locale)) {
    notFound();
  }

  const dictionary = getDictionary(locale);

  return (
    <html lang={locale} dir={getDirection(locale)}>
      <body className="min-h-screen bg-sand text-ink antialiased">
        <div className="flex min-h-screen flex-col">
          <SiteHeader locale={locale} dictionary={dictionary} />
          <main className="flex-1">{children}</main>
          <SiteFooter dictionary={dictionary} />
        </div>
      </body>
    </html>
  );
}
