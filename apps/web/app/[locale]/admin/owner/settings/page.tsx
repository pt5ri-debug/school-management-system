import { notFound, redirect } from 'next/navigation';
import { isLocale } from '@sms/i18n';
import { getServerSession, getServerCsrfToken } from '@/lib/security/server-context';
import { prisma } from '@/lib/db';
import { getOwnerAccess, getOwnerSettings, listOwnerLimits } from '@/lib/owner/authority';
import { ownerBranchIds } from '@/lib/owner/shared';
import { OwnerShell } from '@/components/owner/owner-shell';
import { OwnerAccessDenied } from '@/components/owner/access-denied';
import { OwnerSettingsForm } from '@/components/owner/settings-form';
import { OwnerLimitCreateForm } from '@/components/owner/limit-form';
import { ownerLabels } from '@/components/owner/labels';

export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ locale: string }> };

export default async function OwnerSettingsPage({ params }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) redirect(`/${locale}/login`);
  const access = await getOwnerAccess(context);
  if (!access || !access.permissions.settingsManage) return <OwnerAccessDenied locale={locale} />;
  const labels = ownerLabels(locale);
  const branches = await ownerBranchIds(context);
  const [settings, limits, categories, currencies, branchRows] = await Promise.all([
    getOwnerSettings(context),
    listOwnerLimits(context),
    prisma.ownerApprovalCategory.findMany({
      where: { organizationId: context.user.organizationId, isActive: true },
      orderBy: { sortOrder: 'asc' },
    }),
    prisma.organizationCurrency.findMany({
      where: { organizationId: context.user.organizationId, isEnabled: true },
      include: { currency: { select: { code: true, nameEn: true, nameAr: true } } },
    }),
    prisma.branch.findMany({
      where: { organizationId: context.user.organizationId, id: { in: branches } },
      select: { id: true, code: true, nameEn: true, nameAr: true },
      orderBy: { code: 'asc' },
    }),
  ]);
  const csrfToken = await getServerCsrfToken();
  return (
    <OwnerShell locale={locale} title={labels.settings} subtitle={labels.subtitle}>
      <OwnerSettingsForm csrfToken={csrfToken} labels={labels} settings={settings} />
      <OwnerLimitCreateForm
        csrfToken={csrfToken}
        labels={labels}
        categories={categories.map((category) => ({
          value: category.code,
          label: locale === 'ar' ? category.nameAr : category.nameEn,
        }))}
        currencies={currencies.map((currency) => ({
          value: currency.currencyCode,
          label: currency.currencyCode,
        }))}
        branches={branchRows.map((branch) => ({
          value: branch.id,
          label: `${branch.code} · ${locale === 'ar' ? branch.nameAr : branch.nameEn}`,
        }))}
      />
      <section className="rounded-2xl border border-ink/10 bg-card p-5 shadow-sm">
        <h3 className="text-sm font-semibold text-ink">{labels.addLimit}</h3>
        <ul className="mt-3 divide-y divide-ink/10 text-sm">
          {limits.map((limit) => (
            <li key={limit.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>
                {limit.category
                  ? locale === 'ar'
                    ? limit.category.nameAr
                    : limit.category.nameEn
                  : labels.all}{' '}
                · {limit.maxAmountMinor?.toLocaleString(locale) ?? '—'} {limit.currencyCode}
              </span>
              <span className="text-ink/55">
                {limit.branch
                  ? locale === 'ar'
                    ? limit.branch.nameAr
                    : limit.branch.nameEn
                  : labels.allBranches}
              </span>
            </li>
          ))}
          {limits.length === 0 ? <li className="py-2 text-ink/50">{labels.noRecords}</li> : null}
        </ul>
      </section>
    </OwnerShell>
  );
}
