import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { listBranches, listUsersPage } from '@/lib/security/admin';
import { hasPermission } from '@/lib/security/authorization';
import { getServerSession } from '@/lib/security/server-context';

export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  return { title: getDictionary(locale).admin.userAdmin.branchAccessTitle };
}

export default async function BranchAccessPage({ params }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const labels = getDictionary(locale).admin.userAdmin;
  if (!hasPermission(context, 'security.user.view')) {
    return <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{labels.forbidden}</p>;
  }
  const [users, branches] = await Promise.all([
    listUsersPage(context, { pageSize: 100, sort: 'name', direction: 'asc' }),
    hasPermission(context, 'branch.view') ? listBranches(context) : Promise.resolve([]),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold text-ink">{labels.branchAccessTitle}</h2>
        <p className="mt-1 text-sm text-ink/60">{labels.branchAccessSubtitle}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {branches.map((branch) => (
          <div key={branch.id} className="rounded-xl border border-ink/10 bg-card p-4">
            <p className="text-sm font-semibold">{branch.code}</p>
            <p className="text-xs text-ink/55">{locale === 'ar' ? branch.nameAr : branch.nameEn}</p>
          </div>
        ))}
      </div>
      <div className="overflow-x-auto rounded-2xl border border-ink/10 bg-card shadow-sm">
        <table className="w-full min-w-[820px] text-sm">
          <thead className="bg-ink/5 text-xs uppercase tracking-wide text-ink/55">
            <tr>
              <th className="p-3 text-start">{labels.user}</th>
              <th className="p-3 text-start">{labels.effectiveAccess}</th>
              <th className="p-3 text-start">{labels.defaultBranch}</th>
              <th className="p-3 text-start">{labels.status}</th>
            </tr>
          </thead>
          <tbody>
            {users.items.map((user) => (
              <tr key={user.id} className="border-t border-ink/10 align-top">
                <td className="p-3">
                  <Link
                    href={`/${locale}/admin/users/${user.id}`}
                    className="font-medium hover:text-brand"
                  >
                    {user.nameEn}
                  </Link>
                  <div className="text-xs text-ink/50">{user.email}</div>
                </td>
                <td className="p-3 text-xs">
                  {user.allBranches
                    ? labels.allBranches
                    : user.branches.map((branch) => branch.code).join(', ') || '—'}
                </td>
                <td className="p-3 text-xs">{user.defaultBranch?.code ?? labels.none}</td>
                <td className="p-3 text-xs">
                  {user.isLocked
                    ? labels.lockedUsers
                    : user.isActive
                      ? labels.activeUsers
                      : labels.inactiveUsers}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
