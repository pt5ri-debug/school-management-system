import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { SCHOOL_STAGES } from '@sms/shared';
import { ApiStatusCard } from '@/components/api-status-card';
import { StatusBadge } from '@/components/status-badge';
import { API_BASE_URL } from '@/lib/config';

type PageProps = {
  params: Promise<{ locale: string }>;
};

export default async function OverviewPage({ params }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) {
    notFound();
  }

  const dictionary = getDictionary(locale);
  const home = dictionary.home;
  const pillars = [
    home.pillars.tenancy,
    home.pillars.localization,
    home.pillars.money,
    home.pillars.deployment,
  ];

  return (
    <>
      <section className="relative overflow-hidden bg-ink text-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(183,121,31,0.28),transparent_55%)]"
        />
        <div className="relative mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-amber-300">
            {home.eyebrow}
          </p>
          <h1 className="mt-4 max-w-3xl text-4xl font-semibold leading-tight sm:text-5xl">
            {home.title}
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-7 text-white/75">{home.description}</p>
          <ul className="mt-8 flex flex-wrap gap-2">
            {home.badges.map((badge) => (
              <li
                key={badge}
                className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-white/80"
              >
                {badge}
              </li>
            ))}
          </ul>
          <div className="mt-9 flex flex-wrap gap-3">
            <a
              href="#status"
              className="rounded-lg bg-amber-400 px-4 py-2.5 text-sm font-semibold text-ink transition hover:bg-amber-300"
            >
              {dictionary.nav.status}
            </a>
            <a
              href="#capabilities"
              className="rounded-lg border border-white/20 px-4 py-2.5 text-sm font-semibold text-white transition hover:border-white/50"
            >
              {dictionary.nav.overview}
            </a>
          </div>
        </div>
      </section>

      <section id="capabilities" className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="flex items-end gap-4">
          <h2 className="text-2xl font-semibold text-ink">{home.pillarsTitle}</h2>
          <span className="mb-1 hidden h-px flex-1 bg-ink/10 sm:block" />
        </div>
        <div className="mt-7 grid gap-4 md:grid-cols-2">
          {pillars.map((pillar, index) => (
            <article
              key={pillar.title}
              className="rounded-2xl border border-ink/10 bg-card p-6 shadow-sm"
            >
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-brand/10 text-xs font-bold text-brand">
                {String(index + 1).padStart(2, '0')}
              </span>
              <h3 className="mt-4 text-lg font-semibold text-ink">{pillar.title}</h3>
              <p className="mt-2 text-sm leading-6 text-ink/65">{pillar.body}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="border-y border-ink/10 bg-card">
        <div className="mx-auto max-w-6xl px-4 py-9 sm:px-6">
          <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-ink/50">
            {home.stagesTitle}
          </h2>
          <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {SCHOOL_STAGES.map((stage, index) => (
              <li
                key={stage}
                className="flex items-center gap-3 rounded-xl border border-ink/10 bg-sand px-4 py-3"
              >
                <span className="text-xs font-bold text-accent">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <span className="text-sm font-medium text-ink">{home.stages[stage]}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="status" className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <h2 className="text-2xl font-semibold text-ink">{home.statusTitle}</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-ink/65">{home.statusDescription}</p>
        <div className="mt-7 grid gap-4 lg:grid-cols-2">
          <article className="flex flex-col rounded-2xl border border-ink/10 bg-card p-5 shadow-sm">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-base font-semibold text-ink">{home.status.webLabel}</h3>
                <p className="mt-2 text-sm leading-6 text-ink/65">{home.stack.web}</p>
              </div>
              <StatusBadge tone="ok">{home.status.online}</StatusBadge>
            </div>
            <p className="mt-auto pt-5 text-xs text-ink/45">/api/health</p>
          </article>
          <ApiStatusCard
            apiBaseUrl={API_BASE_URL}
            labels={{
              title: home.status.apiLabel,
              hint: home.status.apiHint,
              errorHint: home.status.errorHint,
              checking: home.status.checking,
              online: home.status.online,
              offline: home.status.offline,
              refresh: home.status.refresh,
            }}
          />
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
        <div className="grid gap-5 lg:grid-cols-2">
          <article className="rounded-2xl bg-ink p-6 text-white">
            <h2 className="text-lg font-semibold">{home.stackTitle}</h2>
            <dl className="mt-5 grid gap-3 text-sm">
              {Object.values(home.stack).map((value) => (
                <div
                  key={value}
                  className="flex items-start gap-3 border-b border-white/10 pb-3 last:border-0 last:pb-0"
                >
                  <span
                    className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-300"
                    aria-hidden="true"
                  />
                  <dd className="text-white/75">{value}</dd>
                </div>
              ))}
            </dl>
          </article>
          <article className="rounded-2xl border border-ink/10 bg-card p-6 shadow-sm">
            <h2 className="text-lg font-semibold text-ink">{home.guardrailsTitle}</h2>
            <ul className="mt-5 grid gap-3 text-sm">
              {home.guardrails.map((item) => (
                <li key={item} className="flex items-start gap-3">
                  <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-brand/10 text-[10px] font-bold text-brand">
                    ✓
                  </span>
                  <span className="leading-6 text-ink/70">{item}</span>
                </li>
              ))}
            </ul>
          </article>
        </div>
      </section>
    </>
  );
}
