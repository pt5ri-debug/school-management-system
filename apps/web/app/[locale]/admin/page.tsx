import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { getDashboard } from '@/lib/security/admin';
import { hasPermission } from '@/lib/security/authorization';
import { getServerSession } from '@/lib/security/server-context';

export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  return { title: getDictionary(locale).admin.userAdmin.dashboardTitle };
}

export default async function AdminDashboardPage({ params }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const labels = getDictionary(locale).admin.userAdmin;
  if (!hasPermission(context, 'security.user.view')) {
    return <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{labels.forbidden}</p>;
  }
  const dashboard = await getDashboard(context);
  const cards = [
    { label: labels.totalUsers, value: dashboard.counts.total },
    { label: labels.activeUsers, value: dashboard.counts.active },
    { label: labels.inactiveUsers, value: dashboard.counts.inactive },
    { label: labels.lockedUsers, value: dashboard.counts.locked },
  ];
  return (
    <div className="space-y-8">
      <p className="max-w-3xl text-sm leading-6 text-ink/65">{labels.dashboardSubtitle}</p>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <div key={card.label} className="rounded-2xl border border-ink/10 bg-card p-5 shadow-sm">
            <p className="text-sm text-ink/55">{card.label}</p>
            <p className="mt-2 text-3xl font-semibold text-ink">{card.value}</p>
          </div>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-ink/10 bg-card p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-ink">{labels.usersByRole}</h2>
          <ul className="mt-4 divide-y divide-ink/10 text-sm">
            {dashboard.usersByRole.map((role) => (
              <li key={role.code} className="flex items-center justify-between gap-3 py-2">
                <span>
                  {locale === 'ar' ? role.nameAr : role.nameEn}{' '}
                  <span className="text-ink/45">({role.code})</span>
                </span>
                <span className="font-semibold text-ink">{role.count}</span>
              </li>
            ))}
            {dashboard.usersByRole.length === 0 ? (
              <li className="py-2 text-ink/50">{labels.noData}</li>
            ) : null}
          </ul>
        </section>
        <section className="rounded-2xl border border-ink/10 bg-card p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-ink">{labels.usersByBranch}</h2>
          <ul className="mt-4 divide-y divide-ink/10 text-sm">
            {dashboard.usersByBranch.map((branch) => (
              <li key={branch.id} className="flex items-center justify-between gap-3 py-2">
                <span>
                  {locale === 'ar' ? branch.nameAr : branch.nameEn}{' '}
                  <span className="text-ink/45">({branch.code})</span>
                </span>
                <span className="font-semibold text-ink">{branch.count}</span>
              </li>
            ))}
            {dashboard.usersByBranch.length === 0 ? (
              <li className="py-2 text-ink/50">{labels.noData}</li>
            ) : null}
          </ul>
          <p className="mt-3 text-xs text-ink/55">
            {labels.allBranchesCount}: {dashboard.allBranchesUsers}
          </p>
        </section>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-ink/10 bg-card p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-ink">{labels.recentUsers}</h2>
          <ul className="mt-4 divide-y divide-ink/10 text-sm">
            {dashboard.recentUsers.map((user) => (
              <li key={user.id} className="flex items-center justify-between gap-3 py-2">
                <Link
                  href={`/${locale}/admin/users/${user.id}`}
                  className="min-w-0 truncate hover:text-brand"
                >
                  {user.nameEn} · {user.email}
                </Link>
                <span className="shrink-0 text-xs text-ink/45">
                  {new Date(user.createdAt).toLocaleDateString(locale)}
                </span>
              </li>
            ))}
            {dashboard.recentUsers.length === 0 ? (
              <li className="py-2 text-ink/50">{labels.noData}</li>
            ) : null}
          </ul>
        </section>
        <section className="rounded-2xl border border-ink/10 bg-card p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-ink">{labels.recentActions}</h2>
          <ul className="mt-4 divide-y divide-ink/10 text-sm">
            {dashboard.recentAudit.map((event) => (
              <li key={event.id} className="py-2">
                <p className="font-medium text-ink">{event.action}</p>
                <p className="text-xs text-ink/50">
                  {new Date(event.createdAt).toLocaleString(locale)}
                </p>
              </li>
            ))}
            {dashboard.recentAudit.length === 0 ? (
              <li className="py-2 text-ink/50">{labels.noData}</li>
            ) : null}
          </ul>
        </section>
      </div>
    </div>
  );
}
