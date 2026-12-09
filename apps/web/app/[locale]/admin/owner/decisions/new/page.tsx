import { notFound, redirect } from 'next/navigation';
import { isLocale } from '@sms/i18n';
import { getServerSession, getServerCsrfToken } from '@/lib/security/server-context';
import { prisma } from '@/lib/db';
import { getOwnerAccess } from '@/lib/owner/authority';
import { listAccessibleUsers, ownerBranchIds } from '@/lib/owner/shared';
import { OwnerShell } from '@/components/owner/owner-shell';
import { OwnerAccessDenied } from '@/components/owner/access-denied';
import { OwnerDecisionCreateForm } from '@/components/owner/decision-create-form';
import { ownerLabels } from '@/components/owner/labels';

export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ locale: string }> };

export default async function NewOwnerDecisionPage({ params }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) redirect(`/${locale}/login`);
  const access = await getOwnerAccess(context);
  if (!access) return <OwnerAccessDenied locale={locale} />;
  if (!access.permissions.decisionManage) return <OwnerAccessDenied locale={locale} />;
  const branches = await ownerBranchIds(context);
  const [branchRows, users] = await Promise.all([
    prisma.branch.findMany({
      where: { organizationId: context.user.organizationId, id: { in: branches } },
      orderBy: { code: 'asc' },
      select: { id: true, code: true, nameEn: true, nameAr: true },
    }),
    listAccessibleUsers(prisma, context.user.organizationId, branches),
  ]);
  const labels = ownerLabels(locale);
  return (
    <OwnerShell locale={locale} title={labels.addDecision} subtitle={labels.subtitle}>
      <OwnerDecisionCreateForm
        csrfToken={await getServerCsrfToken()}
        labels={labels}
        locale={locale}
        branches={branchRows.map((branch) => ({
          value: branch.id,
          label: `${branch.code} · ${locale === 'ar' ? branch.nameAr : branch.nameEn}`,
        }))}
        users={users.map((user) => ({
          value: user.id,
          label: `${locale === 'ar' ? user.nameAr : user.nameEn} · ${user.email}`,
        }))}
        defaultBranchId={context.user.defaultBranchId ?? null}
      />
    </OwnerShell>
  );
}
