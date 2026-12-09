import { notFound, redirect } from 'next/navigation';
import { isLocale } from '@sms/i18n';
import { getServerSession, getServerCsrfToken } from '@/lib/security/server-context';
import { prisma } from '@/lib/db';
import { getOwnerAccess } from '@/lib/owner/authority';
import { listDelegations } from '@/lib/owner/delegations';
import { listAccessibleUsers, ownerBranchIds } from '@/lib/owner/shared';
import { OwnerShell } from '@/components/owner/owner-shell';
import { OwnerAccessDenied } from '@/components/owner/access-denied';
import { OwnerDelegationCreateForm } from '@/components/owner/delegation-create-form';
import { OwnerDelegationRevokeButton } from '@/components/owner/delegation-revoke-button';
import { OwnerStatusPill } from '@/components/owner/status-pill';
import { ownerLabels } from '@/components/owner/labels';

export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ locale: string }> };

export default async function OwnerDelegationsPage({ params }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) redirect(`/${locale}/login`);
  const access = await getOwnerAccess(context);
  if (!access) return <OwnerAccessDenied locale={locale} />;
  const labels = ownerLabels(locale);
  const branches = await ownerBranchIds(context);
  const [result, branchRows, categories, currencies, users] = await Promise.all([
    listDelegations(context, { page: 1, pageSize: 50 }),
    prisma.branch.findMany({
      where: { organizationId: context.user.organizationId, id: { in: branches } },
      select: { id: true, code: true, nameEn: true, nameAr: true },
      orderBy: { code: 'asc' },
    }),
    prisma.ownerApprovalCategory.findMany({
      where: { organizationId: context.user.organizationId, isActive: true },
      orderBy: { sortOrder: 'asc' },
    }),
    prisma.organizationCurrency.findMany({
      where: { organizationId: context.user.organizationId, isEnabled: true },
      include: { currency: { select: { code: true, nameEn: true, nameAr: true } } },
    }),
    listAccessibleUsers(prisma, context.user.organizationId, branches),
  ]);
  const csrfToken = await getServerCsrfToken();
  return (
    <OwnerShell locale={locale} title={labels.delegations} subtitle={labels.subtitle}>
      {access.permissions.delegationManage ? (
        <OwnerDelegationCreateForm
          csrfToken={csrfToken}
          labels={labels}
          users={users.map((user) => ({
            value: user.id,
            label: `${locale === 'ar' ? user.nameAr : user.nameEn} · ${user.email}`,
          }))}
          categories={categories.map((category) => ({
            value: category.code,
            label: locale === 'ar' ? category.nameAr : category.nameEn,
          }))}
          branches={branchRows.map((branch) => ({
            value: branch.id,
            label: `${branch.code} · ${locale === 'ar' ? branch.nameAr : branch.nameEn}`,
          }))}
          currencies={currencies.map((currency) => ({
            value: currency.currencyCode,
            label: currency.currencyCode,
          }))}
        />
      ) : null}
      <div className="overflow-x-auto rounded-2xl border border-ink/10 bg-card shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-ink/5 text-xs uppercase tracking-[0.12em] text-ink/50">
            <tr>
              <th className="px-4 py-3 text-start">{labels.delegate}</th>
              <th className="px-4 py-3 text-start">{labels.category}</th>
              <th className="px-4 py-3 text-start">{labels.scope}</th>
              <th className="px-4 py-3 text-start">{labels.startsAt}</th>
              <th className="px-4 py-3 text-start">{labels.endsAt}</th>
              <th className="px-4 py-3 text-start">{labels.status}</th>
            </tr>
          </thead>
          <tbody>
            {result.items.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-ink/50">
                  {labels.noRecords}
                </td>
              </tr>
            ) : (
              result.items.map((delegation) => (
                <tr key={delegation.id} className="border-t border-ink/5">
                  <td className="px-4 py-3">
                    {locale === 'ar' ? delegation.delegate.nameAr : delegation.delegate.nameEn}
                  </td>
                  <td className="px-4 py-3">
                    {delegation.category
                      ? locale === 'ar'
                        ? delegation.category.nameAr
                        : delegation.category.nameEn
                      : labels.all}
                  </td>
                  <td className="px-4 py-3">
                    {delegation.allBranches
                      ? labels.allBranches
                      : delegation.branch
                        ? locale === 'ar'
                          ? delegation.branch.nameAr
                          : delegation.branch.nameEn
                        : '—'}
                  </td>
                  <td className="px-4 py-3">{delegation.startsAt.toLocaleDateString(locale)}</td>
                  <td className="px-4 py-3">{delegation.endsAt.toLocaleDateString(locale)}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-col gap-2">
                      <OwnerStatusPill
                        status={
                          delegation.isActive && !delegation.revokedAt ? 'ACTIVE' : 'INACTIVE'
                        }
                      />
                      {delegation.isActive &&
                      !delegation.revokedAt &&
                      access.permissions.delegationManage ? (
                        <OwnerDelegationRevokeButton
                          delegationId={delegation.id}
                          csrfToken={csrfToken}
                          labels={labels}
                        />
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </OwnerShell>
  );
}
