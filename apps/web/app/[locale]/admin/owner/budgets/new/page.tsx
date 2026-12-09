import { notFound, redirect } from 'next/navigation';
import { isLocale } from '@sms/i18n';
import { getServerSession, getServerCsrfToken } from '@/lib/security/server-context';
import { prisma } from '@/lib/db';
import { getOwnerAccess } from '@/lib/owner/authority';
import { ownerBranchIds } from '@/lib/owner/shared';
import { OwnerShell } from '@/components/owner/owner-shell';
import { OwnerAccessDenied } from '@/components/owner/access-denied';
import { OwnerBudgetCreateForm } from '@/components/owner/budget-create-form';
import { ownerLabels } from '@/components/owner/labels';

export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ locale: string }> };

export default async function NewOwnerBudgetPage({ params }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) redirect(`/${locale}/login`);
  const access = await getOwnerAccess(context);
  if (!access) return <OwnerAccessDenied locale={locale} />;
  if (!access.permissions.budgetManage) return <OwnerAccessDenied locale={locale} />;
  const branches = await ownerBranchIds(context);
  const [branchRows, currencies, years] = await Promise.all([
    prisma.branch.findMany({
      where: { organizationId: context.user.organizationId, id: { in: branches } },
      orderBy: { code: 'asc' },
      select: { id: true, code: true, nameEn: true, nameAr: true },
    }),
    prisma.organizationCurrency.findMany({
      where: { organizationId: context.user.organizationId, isEnabled: true },
      include: { currency: { select: { code: true, nameEn: true, nameAr: true } } },
    }),
    prisma.academicYear.findMany({
      where: { organizationId: context.user.organizationId, isActive: true },
      orderBy: { startsOn: 'desc' },
      select: { id: true, name: true },
      take: 50,
    }),
  ]);
  const labels = ownerLabels(locale);
  return (
    <OwnerShell locale={locale} title={labels.addBudget} subtitle={labels.subtitle}>
      <OwnerBudgetCreateForm
        csrfToken={await getServerCsrfToken()}
        labels={labels}
        locale={locale}
        branches={branchRows.map((branch) => ({
          value: branch.id,
          label: `${branch.code} · ${locale === 'ar' ? branch.nameAr : branch.nameEn}`,
        }))}
        currencies={currencies.map((currency) => ({
          value: currency.currencyCode,
          label: `${currency.currencyCode} · ${locale === 'ar' ? currency.currency.nameAr : currency.currency.nameEn}`,
        }))}
        academicYears={years.map((year) => ({ value: year.id, label: year.name }))}
        defaultBranchId={context.user.defaultBranchId ?? null}
      />
    </OwnerShell>
  );
}
