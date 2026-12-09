import { notFound, redirect } from 'next/navigation';
import { isLocale } from '@sms/i18n';
import { getServerSession, getServerCsrfToken } from '@/lib/security/server-context';
import { hasPermission } from '@/lib/security/authorization';
import { prisma } from '@/lib/db';
import { getOwnerAccess, listOwnerAuthorities } from '@/lib/owner/authority';
import { listAccessibleUsers, ownerBranchIds } from '@/lib/owner/shared';
import { OWNER_PERMISSIONS } from '@/lib/owner/constants';
import { OwnerShell } from '@/components/owner/owner-shell';
import { OwnerAccessDenied } from '@/components/owner/access-denied';
import {
  OwnerAuthorityGrantForm,
  OwnerAuthorityRevokeButton,
} from '@/components/owner/authority-form';
import { OwnerStatusPill } from '@/components/owner/status-pill';
import { ownerLabels } from '@/components/owner/labels';

export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ locale: string }> };

export default async function OwnerAuthorityPage({ params }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) redirect(`/${locale}/login`);
  const canManage = hasPermission(context, OWNER_PERMISSIONS.authorityManage);
  const access = await getOwnerAccess(context);
  if (!access && !canManage) return <OwnerAccessDenied locale={locale} />;
  const labels = ownerLabels(locale);
  const branches = await ownerBranchIds(context);
  const [grants, users] = await Promise.all([
    listOwnerAuthorities(context),
    listAccessibleUsers(prisma, context.user.organizationId, branches),
  ]);
  const csrfToken = await getServerCsrfToken();
  return (
    <OwnerShell locale={locale} title={labels.authority} subtitle={labels.subtitle}>
      {canManage ? (
        <OwnerAuthorityGrantForm
          csrfToken={csrfToken}
          labels={labels}
          users={users.map((user) => ({
            value: user.id,
            label: `${locale === 'ar' ? user.nameAr : user.nameEn} · ${user.email}`,
          }))}
        />
      ) : null}
      <div className="overflow-x-auto rounded-2xl border border-ink/10 bg-card shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-ink/5 text-xs uppercase tracking-[0.12em] text-ink/50">
            <tr>
              <th className="px-4 py-3 text-start">{labels.grantee}</th>
              <th className="px-4 py-3 text-start">{labels.grantedBy}</th>
              <th className="px-4 py-3 text-start">{labels.created}</th>
              <th className="px-4 py-3 text-start">{labels.status}</th>
              <th className="px-4 py-3 text-start">{labels.actions}</th>
            </tr>
          </thead>
          <tbody>
            {grants.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-ink/50">
                  {labels.noRecords}
                </td>
              </tr>
            ) : (
              grants.map((grant) => (
                <tr key={grant.id} className="border-t border-ink/5">
                  <td className="px-4 py-3">
                    {locale === 'ar' ? grant.user.nameAr : grant.user.nameEn} · {grant.user.email}
                  </td>
                  <td className="px-4 py-3">
                    {locale === 'ar' ? grant.grantedByUser.nameAr : grant.grantedByUser.nameEn}
                  </td>
                  <td className="px-4 py-3">{grant.grantedAt.toLocaleDateString(locale)}</td>
                  <td className="px-4 py-3">
                    <OwnerStatusPill
                      status={grant.isActive && !grant.revokedAt ? 'ACTIVE' : 'INACTIVE'}
                    />
                  </td>
                  <td className="px-4 py-3">
                    {grant.isActive && !grant.revokedAt && canManage ? (
                      <OwnerAuthorityRevokeButton
                        userId={grant.userId}
                        csrfToken={csrfToken}
                        labels={labels}
                      />
                    ) : (
                      '—'
                    )}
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
