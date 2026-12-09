import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { getServerCsrfToken, getServerSession } from '@/lib/security/server-context';
import { hasPermission } from '@/lib/security/authorization';
import { prisma } from '@/lib/db';
import { SELF_SERVICE_LINKS } from '@/lib/dashboard/constants';
import { ChangePasswordForm } from '@/components/admin/change-password-form';
import { SignOutButton } from '@/components/admin/sign-out-button';

export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  return { title: getDictionary(locale).dashboard.account.title };
}

export default async function AccountPage({ params }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) redirect(`/${locale}/login`);
  const dictionary = getDictionary(locale);
  const labels = dictionary.dashboard;
  const branches = await prisma.branch.findMany({
    where: {
      organizationId: context.user.organizationId,
      ...(context.allBranches ? {} : { id: { in: [...context.branchIds] } }),
    },
    select: { nameEn: true, nameAr: true },
    orderBy: { nameEn: 'asc' },
  });
  const selfService = SELF_SERVICE_LINKS.filter(
    (link) => link.permission === null || hasPermission(context, link.permission),
  );
  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-ink/10 bg-card p-6 shadow-sm">
        <h2 className="text-xl font-semibold text-ink">{labels.account.title}</h2>
        <p className="mt-2 text-sm text-ink/60">{labels.account.subtitle}</p>
        <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="text-xs uppercase tracking-[0.12em] text-ink/45">
              {labels.account.profile}
            </dt>
            <dd className="mt-1 font-medium text-ink">
              {locale === 'ar' ? (context.user.nameAr ?? context.user.nameEn) : context.user.nameEn}
            </dd>
            <dd className="text-xs text-ink/50">{context.user.email}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-[0.12em] text-ink/45">
              {labels.account.roles}
            </dt>
            <dd className="mt-1 text-ink/75">{context.user.roles.join(', ') || '—'}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-[0.12em] text-ink/45">
              {labels.account.permissions}
            </dt>
            <dd className="mt-1 text-ink/75">{context.permissions.size}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-[0.12em] text-ink/45">
              {labels.account.branches}
            </dt>
            <dd className="mt-1 text-ink/75">
              {context.allBranches
                ? labels.allBranches
                : branches
                    .map((branch) => (locale === 'ar' ? branch.nameAr : branch.nameEn))
                    .join(', ') || '—'}
            </dd>
          </div>
        </dl>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-ink/10 bg-card p-6 shadow-sm">
          <h3 className="text-lg font-semibold text-ink">{labels.account.selfService}</h3>
          {selfService.length === 0 ? (
            <p className="mt-3 text-sm text-ink/50">{labels.account.noSelfService}</p>
          ) : (
            <div className="mt-4 flex flex-wrap gap-2">
              {selfService.map((link) => (
                <Link
                  key={link.href}
                  href={`/${locale}${link.href}`}
                  className="rounded-xl border border-ink/10 px-3 py-2 text-sm font-medium text-ink/70 transition hover:border-brand/30 hover:text-brand"
                >
                  {locale === 'ar' ? link.labelAr : link.labelEn}
                </Link>
              ))}
            </div>
          )}
          <div className="mt-6">
            <SignOutButton
              locale={locale}
              csrfToken={(await getServerCsrfToken()) ?? ''}
              label={labels.account.signOut}
            />
          </div>
        </section>

        <section className="rounded-2xl border border-ink/10 bg-card p-6 shadow-sm">
          <h3 className="text-lg font-semibold text-ink">{labels.account.changePassword}</h3>
          <div className="mt-4">
            <ChangePasswordForm
              csrfToken={(await getServerCsrfToken()) ?? ''}
              labels={dictionary.auth}
            />
          </div>
        </section>
      </div>
    </div>
  );
}
