import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { SCHOOL_STAGES } from '@sms/shared';
import { getRequestBranding } from '@/lib/branding/branding';

type PageProps = {
  params: Promise<{ locale: string }>;
};

function CheckIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="h-4 w-4" fill="currentColor">
      <path d="M16.7 5.3a1 1 0 0 1 0 1.4l-7.5 7.5a1 1 0 0 1-1.4 0L3.3 9.7a1 1 0 1 1 1.4-1.4l3.8 3.8 6.8-6.8a1 1 0 0 1 1.4 0Z" />
    </svg>
  );
}

function SectionHeading({
  eyebrow,
  title,
  subtitle,
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
}) {
  return (
    <div className="mx-auto max-w-3xl text-center">
      <p className="text-xs font-semibold uppercase tracking-[0.22em] text-brand">{eyebrow}</p>
      <h2 className="mt-3 text-3xl font-semibold tracking-tight text-ink sm:text-4xl">{title}</h2>
      {subtitle ? <p className="mt-4 text-base leading-7 text-ink/60">{subtitle}</p> : null}
    </div>
  );
}

export default async function HomePage({ params }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  const dictionary = getDictionary(locale);
  const home = dictionary.home;
  const branding = await getRequestBranding();
  const isArabic = locale === 'ar';
  const institutionName =
    (isArabic ? branding.nameAr : branding.nameEn) || dictionary.common.institutionFallback;
  const slogan =
    (isArabic ? branding.sloganAr : branding.sloganEn) ||
    dictionary.common.institutionSloganFallback;

  return (
    <>
      <section className="relative overflow-hidden bg-ink text-white">
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(circle_at_20%_10%,rgba(183,121,31,0.32),transparent_45%),radial-gradient(circle_at_85%_80%,rgba(24,93,88,0.55),transparent_45%)]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-[0.08] [background-image:linear-gradient(to_right,white_1px,transparent_1px),linear-gradient(to_bottom,white_1px,transparent_1px)] [background-size:56px_56px]"
        />
        <div className="relative mx-auto grid max-w-7xl gap-12 px-4 py-20 sm:px-6 lg:grid-cols-[1.15fr_0.85fr] lg:items-center lg:px-8 lg:py-28">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-amber-300/30 bg-amber-300/10 px-3.5 py-1.5 text-xs font-semibold text-amber-200">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-300" aria-hidden="true" />
              {home.hero.eyebrow}
            </span>
            <h1 className="mt-6 max-w-3xl text-4xl font-semibold leading-[1.15] tracking-tight sm:text-5xl lg:text-6xl">
              {home.hero.title}
            </h1>
            <p className="mt-6 max-w-2xl text-base leading-8 text-white/75 sm:text-lg">
              {home.hero.description}
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <Link
                href={`/${locale}/login`}
                className="rounded-xl bg-amber-400 px-6 py-3 text-sm font-bold text-ink shadow-lg shadow-amber-950/20 transition hover:bg-amber-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-200"
              >
                {home.hero.primaryCta}
              </Link>
              <a
                href="#about"
                className="rounded-xl border border-white/20 px-6 py-3 text-sm font-semibold text-white transition hover:border-white/50 hover:bg-white/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
              >
                {home.hero.secondaryCta}
              </a>
            </div>
            <p className="mt-8 text-sm text-white/45">{home.hero.trustLine}</p>
          </div>

          <div className="relative">
            <div
              aria-hidden="true"
              className="absolute -inset-6 rounded-[2.5rem] bg-white/5 blur-2xl"
            />
            <div className="relative rounded-[2rem] border border-white/15 bg-white/[0.07] p-6 shadow-2xl backdrop-blur sm:p-8">
              <div className="flex items-center gap-4 border-b border-white/10 pb-6">
                <span className="grid h-14 w-14 place-items-center rounded-2xl bg-amber-300/15 text-2xl font-semibold text-amber-200">
                  {institutionName.slice(0, 1)}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-base font-semibold text-white">{institutionName}</p>
                  <p className="truncate text-sm text-white/55">{slogan}</p>
                </div>
              </div>
              <dl className="mt-6 grid grid-cols-2 gap-4">
                <div className="rounded-2xl border border-white/10 bg-white/[0.05] p-4">
                  <dt className="text-xs text-white/50">{home.stages.title}</dt>
                  <dd className="mt-2 text-2xl font-semibold text-white">4</dd>
                </div>
                <div className="rounded-2xl border border-white/10 bg-white/[0.05] p-4">
                  <dt className="text-xs text-white/50">{home.about.eyebrow}</dt>
                  <dd className="mt-2 text-lg font-semibold text-white">AR / EN</dd>
                </div>
              </dl>
              <ul className="mt-6 space-y-3">
                {home.about.points.map((point) => (
                  <li
                    key={point}
                    className="flex items-start gap-3 text-sm leading-6 text-white/70"
                  >
                    <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-emerald-400/15 text-emerald-300">
                      <CheckIcon />
                    </span>
                    {point}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      <section id="about" className="mx-auto max-w-7xl scroll-mt-24 px-4 py-20 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
          <div className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-brand to-ink p-8 text-white shadow-xl">
            <div
              aria-hidden="true"
              className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-amber-300/20 blur-2xl"
            />
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-amber-200">
              {home.about.eyebrow}
            </p>
            <p className="mt-8 text-2xl font-semibold leading-9">“{slogan}”</p>
            <div className="mt-10 h-px w-20 bg-white/30" />
            <p className="mt-6 text-sm leading-7 text-white/65">{home.footer.description}</p>
          </div>
          <div>
            <h2 className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
              {home.about.title}
            </h2>
            <p className="mt-5 text-base leading-8 text-ink/65">{home.about.body}</p>
            <ul className="mt-7 grid gap-3 sm:grid-cols-3">
              {home.about.points.map((point, index) => (
                <li
                  key={point}
                  className="rounded-2xl border border-ink/10 bg-card p-4 text-sm leading-6 text-ink/65 shadow-sm"
                >
                  <span className="mb-3 grid h-7 w-7 place-items-center rounded-lg bg-brand/10 text-xs font-bold text-brand">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  {point}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="border-y border-ink/10 bg-card">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
          <SectionHeading
            eyebrow={home.objectives.eyebrow}
            title={home.objectives.title}
            subtitle={home.objectives.subtitle}
          />
          <div className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {home.objectives.items.map((item, index) => (
              <article
                key={item.title}
                className="group rounded-2xl border border-ink/10 bg-sand/50 p-6 transition hover:-translate-y-0.5 hover:border-brand/30 hover:shadow-lg"
              >
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand/10 text-sm font-bold text-brand">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <h3 className="mt-5 text-lg font-semibold text-ink">{item.title}</h3>
                <p className="mt-2 text-sm leading-7 text-ink/60">{item.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow={home.beneficiaries.eyebrow}
          title={home.beneficiaries.title}
          subtitle={home.beneficiaries.subtitle}
        />
        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {home.beneficiaries.items.map((item) => (
            <article
              key={item.title}
              className="rounded-2xl border border-ink/10 bg-card p-6 shadow-sm"
            >
              <div className="flex items-start gap-4">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-100 text-sm font-bold text-amber-800">
                  {item.title.slice(0, 1)}
                </span>
                <div>
                  <h3 className="font-semibold text-ink">{item.title}</h3>
                  <p className="mt-2 text-sm leading-7 text-ink/60">{item.body}</p>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section id="services" className="scroll-mt-24 border-y border-ink/10 bg-ink/[0.03]">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
          <SectionHeading
            eyebrow={home.services.eyebrow}
            title={home.services.title}
            subtitle={home.services.subtitle}
          />
          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {home.services.items.map((item, index) => (
              <article
                key={item.title}
                className="rounded-2xl border border-ink/10 bg-card p-5 shadow-sm transition hover:border-brand/30"
              >
                <span className="text-xs font-bold text-brand">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <h3 className="mt-3 font-semibold text-ink">{item.title}</h3>
                <p className="mt-2 text-sm leading-6 text-ink/60">{item.description}</p>
              </article>
            ))}
          </div>
          <p className="mx-auto mt-8 max-w-3xl rounded-2xl border border-brand/15 bg-brand/5 px-5 py-4 text-center text-sm leading-6 text-ink/60">
            {home.services.note}
          </p>
        </div>
      </section>

      <section id="stages" className="mx-auto max-w-7xl scroll-mt-24 px-4 py-20 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow={home.stages.eyebrow}
          title={home.stages.title}
          subtitle={home.stages.subtitle}
        />
        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {SCHOOL_STAGES.map((stage, index) => (
            <article
              key={stage}
              className="rounded-2xl border border-ink/10 bg-gradient-to-b from-card to-sand p-6 text-center shadow-sm"
            >
              <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-brand text-sm font-bold text-white">
                {String(index + 1).padStart(2, '0')}
              </span>
              <h3 className="mt-5 text-lg font-semibold text-ink">{home.stages.items[stage]}</h3>
            </article>
          ))}
        </div>
      </section>

      <section className="border-y border-ink/10 bg-card">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-20 sm:px-6 lg:grid-cols-[0.8fr_1.2fr] lg:px-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-brand">
              {home.benefits.eyebrow}
            </p>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
              {home.benefits.title}
            </h2>
            <p className="mt-4 text-base leading-7 text-ink/60">{home.benefits.subtitle}</p>
          </div>
          <ul className="grid gap-3 sm:grid-cols-2">
            {home.benefits.items.map((item) => (
              <li
                key={item}
                className="flex items-start gap-3 rounded-2xl border border-ink/10 bg-sand/50 p-4 text-sm leading-6 text-ink/70"
              >
                <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-emerald-100 text-emerald-700">
                  <CheckIcon />
                </span>
                {item}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-brand via-brand to-ink px-6 py-14 text-center text-white shadow-xl sm:px-12">
          <div
            aria-hidden="true"
            className="absolute -left-20 -top-20 h-64 w-64 rounded-full bg-amber-300/20 blur-3xl"
          />
          <div className="relative mx-auto max-w-3xl">
            <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
              {home.closing.title}
            </h2>
            <p className="mt-5 text-base leading-8 text-white/75">{home.closing.description}</p>
            <Link
              href={`/${locale}/login`}
              className="mt-8 inline-flex rounded-xl bg-amber-400 px-7 py-3 text-sm font-bold text-ink transition hover:bg-amber-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-200"
            >
              {home.closing.cta}
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
