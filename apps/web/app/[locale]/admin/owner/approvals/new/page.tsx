import { notFound, redirect } from 'next/navigation';
import { isLocale } from '@sms/i18n';
import { getServerSession, getServerCsrfToken } from '@/lib/security/server-context';
import { prisma } from '@/lib/db';
import { getOwnerAccess, ensureOwnerConfiguration } from '@/lib/owner/authority';
import { ownerBranchIds } from '@/lib/owner/shared';
import { OwnerShell } from '@/components/owner/owner-shell';
import { OwnerAccessDenied } from '@/components/owner/access-denied';
import { OwnerApprovalCreateForm } from '@/components/owner/approval-create-form';
import { ownerLabels } from '@/components/owner/labels';

export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ locale: string }> };

export default async function NewOwnerApprovalPage({ params }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) redirect(`/${locale}/login`);
  const access = await getOwnerAccess(context);
  if (!access) return <OwnerAccessDenied locale={locale} />;
  if (!access.permissions.approvalCreate) return <OwnerAccessDenied locale={locale} />;
  await ensureOwnerConfiguration(context);
  const branches = await ownerBranchIds(context);
  const [branchRows, categories, currencies, budgetLines, departments, employees] =
    await Promise.all([
      prisma.branch.findMany({
        where: { organizationId: context.user.organizationId, id: { in: branches } },
        orderBy: { code: 'asc' },
        select: { id: true, code: true, nameEn: true, nameAr: true },
      }),
      prisma.ownerApprovalCategory.findMany({
        where: { organizationId: context.user.organizationId, isActive: true },
        orderBy: { sortOrder: 'asc' },
      }),
      prisma.organizationCurrency.findMany({
        where: { organizationId: context.user.organizationId, isEnabled: true },
        include: { currency: { select: { code: true, nameEn: true, nameAr: true } } },
      }),
      prisma.financeBudgetLine.findMany({
        where: {
          organizationId: context.user.organizationId,
          branchId: { in: branches },
          budget: { status: 'APPROVED' },
        },
        include: {
          budget: { select: { nameEn: true, nameAr: true, fiscalYear: true, currencyCode: true } },
        },
        orderBy: { code: 'asc' },
        take: 300,
      }),
      prisma.hrDepartment.findMany({
        where: {
          organizationId: context.user.organizationId,
          branchId: { in: branches },
          isActive: true,
        },
        select: { id: true, code: true, nameEn: true, nameAr: true },
        orderBy: { code: 'asc' },
        take: 300,
      }),
      prisma.hrEmployee.findMany({
        where: {
          organizationId: context.user.organizationId,
          branchId: { in: branches },
          isActive: true,
        },
        select: { id: true, employeeNumber: true, nameEn: true, nameAr: true },
        orderBy: { employeeNumber: 'asc' },
        take: 300,
      }),
    ]);
  const labels = ownerLabels(locale);
  return (
    <OwnerShell locale={locale} title={labels.addApproval} subtitle={labels.subtitle}>
      <OwnerApprovalCreateForm
        csrfToken={await getServerCsrfToken()}
        labels={labels}
        locale={locale}
        branches={branchRows.map((branch) => ({
          value: branch.id,
          label: `${branch.code} · ${locale === 'ar' ? branch.nameAr : branch.nameEn}`,
        }))}
        categories={categories.map((category) => ({
          value: category.code,
          label: locale === 'ar' ? category.nameAr : category.nameEn,
          requiresBudget: category.requiresBudget,
        }))}
        currencies={currencies.map((currency) => ({
          value: currency.currencyCode,
          label: locale === 'ar' ? currency.currency.nameAr : currency.currency.nameEn,
        }))}
        budgetLines={budgetLines.map((line) => ({
          value: line.id,
          label: `${line.budget.fiscalYear} · ${line.code} · ${locale === 'ar' ? line.nameAr : line.nameEn} · ${line.budget.currencyCode}`,
          currencyCode: line.budget.currencyCode,
        }))}
        departments={departments.map((department) => ({
          value: department.id,
          label: `${department.code} · ${locale === 'ar' ? department.nameAr : department.nameEn}`,
        }))}
        employees={employees.map((employee) => ({
          value: employee.id,
          label: `${employee.employeeNumber} · ${locale === 'ar' ? employee.nameAr : employee.nameEn}`,
        }))}
        defaultBranchId={context.user.defaultBranchId ?? null}
      />
    </OwnerShell>
  );
}
