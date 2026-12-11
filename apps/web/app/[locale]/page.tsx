import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';

type PageProps = {
  params: Promise<{ locale: string }>;
};

export default async function HomePage({ params }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  const home = getDictionary(locale).home;

  return (
    <section className="relative overflow-hidden bg-ink text-white">
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[radial-gradient(circle_at_20%_10%,rgba(183,121,31,0.32),transparent_45%),radial-gradient(circle_at_85%_80%,rgba(24,93,88,0.55),transparent_45%)]"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 opacity-[0.08] [background-image:linear-gradient(to_right,white_1px,transparent_1px),linear-gradient(to_bottom,white_1px,transparent_1px)] [background-size:56px_56px]"
      />
      <div className="relative mx-auto flex min-h-[calc(100vh-4.5rem)] max-w-4xl flex-col items-center justify-center px-4 py-20 text-center sm:px-6 lg:px-8 lg:py-28">
        <span className="inline-flex items-center gap-2 rounded-full border border-amber-300/30 bg-amber-300/10 px-3.5 py-1.5 text-xs font-semibold text-amber-200">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-300" aria-hidden="true" />
          {home.hero.eyebrow}
        </span>
        <h1 className="mt-6 text-4xl font-semibold leading-[1.15] tracking-tight sm:text-5xl lg:text-6xl">
          {home.hero.title}
        </h1>
        <p className="mt-6 max-w-3xl text-base leading-8 text-white/75 sm:text-lg">
          {home.hero.description}
        </p>
      </div>
    </section>
  );
}
