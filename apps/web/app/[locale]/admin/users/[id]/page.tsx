import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { UserDetailActions } from '@/components/admin/user-detail-actions';
import {
  getUser,
  getUserActivity,
  listBranches,
  listProfiles,
  listRoles,
  listSessions,
} from '@/lib/security/admin';
import { hasPermission } from '@/lib/security/authorization';
import { getServerCsrfToken, getServerSession } from '@/lib/security/server-context';

export const dynamic = 'force-dynamic';

type PageProps = {
  params: Promise<{ locale: string; id: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  return { title: getDictionary(locale).admin.userAdmin.userDetailTitle };
}

export default async function UserDetailPage({ params }: PageProps) {
  const { locale, id } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const labels = getDictionary(locale).admin.userAdmin;
  if (!hasPermission(context, 'security.user.view')) {
    return <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{labels.forbidden}</p>;
  }

  try {
    const [user, roles, branches, profiles, sessions, activity] = await Promise.all([
      getUser(context, id),
      hasPermission(context, 'security.role.manage') ? listRoles(context) : Promise.resolve([]),
      hasPermission(context, 'branch.view') ? listBranches(context) : Promise.resolve([]),
      hasPermission(context, 'security.user.profile') ? listProfiles(context) : Promise.resolve([]),
      hasPermission(context, 'security.session.manage')
        ? listSessions(context, id)
        : Promise.resolve([]),
      hasPermission(context, 'security.audit.view')
        ? getUserActivity(context, id)
        : Promise.resolve([]),
    ]);
    const isSelf = user.id === context.user.id;
    const canManageAccess = hasPermission(context, 'security.user.manage');
    const canLock = hasPermission(context, 'security.user.lock');
    const canReset = hasPermission(context, 'security.user.manage');
    const canRevokeSessions = hasPermission(context, 'security.session.manage');

    return (
      <div className="space-y-6">
        <div>
          <Link href={`/${locale}/admin/users`} className="text-sm text-ink/55 underline">
            {labels.userListTitle}
          </Link>
          <h2 className="mt-2 text-2xl font-semibold text-ink">
            {user.nameEn} {user.nameAr ? `· ${user.nameAr}` : ''}
          </h2>
          <p className="mt-1 text-sm text-ink/60">
            {user.email}
            {user.username ? ` · ${user.username}` : ''}
            {user.employeeNumber ? ` · ${user.employeeNumber}` : ''}
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-xl border border-ink/10 bg-card p-4">
            <p className="text-xs text-ink/50">{labels.category}</p>
            <p className="mt-1 text-sm font-semibold">
              {labels.categories[user.category as keyof typeof labels.categories]}
            </p>
          </div>
          <div className="rounded-xl border border-ink/10 bg-card p-4">
            <p className="text-xs text-ink/50">{labels.status}</p>
            <p className="mt-1 text-sm font-semibold">
              {user.isLocked
                ? labels.lockedUsers
                : user.isActive
                  ? labels.activeUsers
                  : labels.inactiveUsers}
            </p>
          </div>
          <div className="rounded-xl border border-ink/10 bg-card p-4">
            <p className="text-xs text-ink/50">{labels.roles}</p>
            <p className="mt-1 text-sm font-semibold">
              {user.roles.map((role) => role.code).join(', ') || '—'}
            </p>
          </div>
          <div className="rounded-xl border border-ink/10 bg-card p-4">
            <p className="text-xs text-ink/50">{labels.defaultBranch}</p>
            <p className="mt-1 text-sm font-semibold">{user.defaultBranch?.code ?? labels.none}</p>
          </div>
        </div>

        <UserDetailActions
          user={user}
          roles={roles}
          branches={branches}
          profiles={profiles}
          csrfToken={await getServerCsrfToken()}
          labels={labels}
          isSelf={isSelf}
          canManageAccess={canManageAccess}
          canLock={canLock}
          canReset={canReset}
          canRevokeSessions={canRevokeSessions}
        />

        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-ink/10 bg-card p-6 shadow-sm">
            <h2 className="text-lg font-semibold text-ink">{labels.sessions}</h2>
            {sessions.length === 0 ? (
              <p className="mt-3 text-sm text-ink/55">{labels.noSessions}</p>
            ) : (
              <ul className="mt-3 divide-y divide-ink/10 text-sm">
                {sessions.map((session) => (
                  <li key={session.id} className="py-2 text-xs text-ink/65">
                    <span className="font-medium text-ink">
                      {new Date(session.lastSeenAt).toLocaleString(locale)}
                    </span>
                    <span className="block">{session.ipAddress ?? '—'}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="rounded-2xl border border-ink/10 bg-card p-6 shadow-sm">
            <h2 className="text-lg font-semibold text-ink">{labels.activity}</h2>
            {activity.length === 0 ? (
              <p className="mt-3 text-sm text-ink/55">{labels.noActivity}</p>
            ) : (
              <ul className="mt-3 divide-y divide-ink/10 text-sm">
                {activity.map((event) => (
                  <li key={event.id} className="py-2 text-xs">
                    <span className="font-medium text-ink">{event.action}</span>
                    <span className="block text-ink/50">
                      {new Date(event.createdAt).toLocaleString(locale)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    );
  } catch {
    notFound();
  }
}
