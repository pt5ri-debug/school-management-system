import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { prisma } from '@/lib/db';
import { getServerCsrfToken, getServerSession } from '@/lib/security/server-context';
import { getMainDashboard } from '@/lib/dashboard/workspaces';
import { DashboardPreferencesForm } from '@/components/dashboard/dashboard-preferences-form';

export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  return { title: getDictionary(locale).dashboard.title };
}

function safeLandingPage(locale: string, value: string | null): string | null {
  if (!value || !value.startsWith('/')) return null;
  if (value === '/admin' || value === '/admin/') return null;
  if (!value.startsWith('/admin/') && !['/hr', '/payroll', '/notifications'].includes(value)) {
    return null;
  }
  if (value.startsWith(`/${locale}/`)) return value;
  return `/${locale}${value}`;
}

export default async function AdminDashboardPage({ params }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) redirect(`/${locale}/login`);
  const labels = getDictionary(locale).dashboard;
  const dashboard = await getMainDashboard(context);
  const landing = safeLandingPage(locale, dashboard.landingPage);
  if (landing) redirect(landing);
  const branches = await prisma.branch.findMany({
    where: {
      organizationId: context.user.organizationId,
      isActive: true,
      ...(context.allBranches ? {} : { id: { in: [...context.branchIds] } }),
    },
    select: { id: true, nameEn: true, nameAr: true },
    orderBy: { nameEn: 'asc' },
  });
  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-ink/10 bg-card p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-ink">{labels.title}</h2>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-ink/60">{labels.subtitle}</p>
          </div>
          <div className="rounded-2xl bg-brand/10 px-4 py-3 text-xs text-ink/65">
            <p>
              {labels.organization}:{' '}
              {locale === 'ar' ? dashboard.organization.nameAr : dashboard.organization.nameEn}
            </p>
            <p className="mt-1">
              {labels.branch}:{' '}
              {dashboard.branch
                ? locale === 'ar'
                  ? dashboard.branch.nameAr
                  : dashboard.branch.nameEn
                : labels.allBranches}
            </p>
            <p className="mt-1">
              {labels.generatedAt}: {new Date(dashboard.generatedAt).toLocaleString(locale)}
            </p>
          </div>
        </div>
      </section>

      {dashboard.widgets.length === 0 ? (
        <p className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-950">
          {labels.noWorkspaces}
        </p>
      ) : (
        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {dashboard.widgets.map((widget) => (
            <Link
              key={widget.key}
              href={`/${locale}${widget.href}`}
              className="group rounded-2xl border border-ink/10 bg-card p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-brand/30 hover:shadow-md"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="rounded-full bg-brand/10 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-brand">
                  {widget.kind === 'owner'
                    ? labels.nav.owner
                    : widget.kind === 'system'
                      ? labels.nav.system
                      : widget.kind === 'self-service'
                        ? labels.account.selfService
                        : labels.nav.workspaces}
                </span>
                <span className="text-ink/30 transition group-hover:text-brand">→</span>
              </div>
              <h3 className="mt-4 text-lg font-semibold text-ink">
                {locale === 'ar' ? widget.titleAr : widget.titleEn}
              </h3>
              <p className="mt-2 text-sm leading-6 text-ink/60">
                {locale === 'ar' ? widget.descriptionAr : widget.descriptionEn}
              </p>
            </Link>
          ))}
        </section>
      )}

      <DashboardPreferencesForm
        locale={locale}
        labels={labels}
        csrfToken={(await getServerCsrfToken()) ?? ''}
        options={dashboard.widgetOptions}
        initialWidgets={dashboard.preferences.widgets}
        initialOrder={dashboard.preferences.order}
        initialBranchId={dashboard.preferences.defaultBranchId}
        branches={branches}
      />
    </div>
  );
}
