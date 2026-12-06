import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { listBranches, listRoles, listUsersPage } from '@/lib/security/admin';
import { hasPermission } from '@/lib/security/authorization';
import { getServerSession } from '@/lib/security/server-context';

export const dynamic = 'force-dynamic';

type PageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  return { title: getDictionary(locale).admin.userAdmin.userListTitle };
}

function param(
  query: Record<string, string | string[] | undefined>,
  name: string,
): string | undefined {
  const value = query[name];
  return typeof value === 'string' ? value : undefined;
}

export default async function UsersPage({ params, searchParams }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const query = await searchParams;
  const context = await getServerSession();
  if (!context) return null;
  const labels = getDictionary(locale).admin.userAdmin;
  if (!hasPermission(context, 'security.user.view')) {
    return <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{labels.forbidden}</p>;
  }

  const search = param(query, 'search');
  const roleCode = param(query, 'roleCode');
  const branchId = param(query, 'branchId');
  const status = param(query, 'status') as 'all' | 'active' | 'inactive' | 'locked' | undefined;
  const sort = param(query, 'sort') as
    'name' | 'email' | 'created' | 'lastLogin' | 'category' | undefined;
  const direction = param(query, 'direction') as 'asc' | 'desc' | undefined;
  const page = Math.max(1, Number(param(query, 'page') ?? '1') || 1);

  try {
    const [result, roles, branches] = await Promise.all([
      listUsersPage(context, {
        search,
        roleCode,
        branchId,
        status: status ?? 'all',
        sort,
        direction,
        page,
        pageSize: 25,
      }),
      hasPermission(context, 'security.role.manage') ? listRoles(context) : Promise.resolve([]),
      hasPermission(context, 'branch.view') ? listBranches(context) : Promise.resolve([]),
    ]);

    function pageHref(nextPage: number): string {
      const next = new URLSearchParams();
      if (search) next.set('search', search);
      if (roleCode) next.set('roleCode', roleCode);
      if (branchId) next.set('branchId', branchId);
      if (status && status !== 'all') next.set('status', status);
      if (sort) next.set('sort', sort);
      if (direction) next.set('direction', direction);
      next.set('page', String(nextPage));
      return `/${locale}/admin/users?${next.toString()}`;
    }

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-2xl font-semibold text-ink">{labels.userListTitle}</h2>
            <p className="mt-1 text-sm text-ink/60">{labels.userListSubtitle}</p>
          </div>
          {hasPermission(context, 'security.user.create') ? (
            <Link
              href={`/${locale}/admin/users/new`}
              className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white"
            >
              {labels.newUser}
            </Link>
          ) : null}
        </div>

        <form
          method="get"
          className="grid gap-3 rounded-2xl border border-ink/10 bg-card p-4 shadow-sm md:grid-cols-2 xl:grid-cols-6"
        >
          <label className="block text-xs font-medium text-ink xl:col-span-2">
            {labels.searchPlaceholder}
            <input
              name="search"
              defaultValue={search ?? ''}
              placeholder={labels.searchPlaceholder}
              className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-xs font-medium text-ink">
            {labels.filterRole}
            <select
              name="roleCode"
              defaultValue={roleCode ?? ''}
              className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-2 py-2 text-sm"
            >
              <option value="">{labels.allRoles}</option>
              {roles.map((role) => (
                <option key={role.code} value={role.code}>
                  {role.code}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-medium text-ink">
            {labels.filterBranch}
            <select
              name="branchId"
              defaultValue={branchId ?? ''}
              className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-2 py-2 text-sm"
            >
              <option value="">{labels.allBranches}</option>
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.code}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-medium text-ink">
            {labels.filterStatus}
            <select
              name="status"
              defaultValue={status ?? 'all'}
              className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-2 py-2 text-sm"
            >
              <option value="all">{labels.allStatuses}</option>
              <option value="active">{labels.activeUsers}</option>
              <option value="inactive">{labels.inactiveUsers}</option>
              <option value="locked">{labels.lockedUsers}</option>
            </select>
          </label>
          <label className="block text-xs font-medium text-ink">
            {labels.sortBy}
            <select
              name="sort"
              defaultValue={sort ?? 'name'}
              className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-2 py-2 text-sm"
            >
              <option value="name">{labels.sortName}</option>
              <option value="email">{labels.sortEmail}</option>
              <option value="created">{labels.sortCreated}</option>
              <option value="lastLogin">{labels.sortLastLogin}</option>
              <option value="category">{labels.sortCategory}</option>
            </select>
          </label>
          <input type="hidden" name="direction" value={direction ?? 'asc'} />
          <div className="flex items-end gap-2 xl:col-span-2">
            <button
              type="submit"
              className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white"
            >
              {labels.applyFilters}
            </button>
            <Link
              href={`/${locale}/admin/users`}
              className="rounded-lg border border-ink/15 px-4 py-2 text-sm"
            >
              {labels.clearFilters}
            </Link>
          </div>
        </form>

        {result.items.length === 0 ? (
          <p className="rounded-xl border border-dashed border-ink/15 bg-white/50 p-8 text-center text-sm text-ink/60">
            {labels.noUsers}
          </p>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-ink/10 bg-card shadow-sm">
            <table className="w-full min-w-[900px] text-sm">
              <thead className="bg-ink/5 text-xs uppercase tracking-wide text-ink/55">
                <tr>
                  <th className="p-3 text-start">{labels.account}</th>
                  <th className="p-3 text-start">{labels.category}</th>
                  <th className="p-3 text-start">{labels.roles}</th>
                  <th className="p-3 text-start">{labels.branches}</th>
                  <th className="p-3 text-start">{labels.status}</th>
                  <th className="p-3 text-start">{labels.createdAt}</th>
                </tr>
              </thead>
              <tbody>
                {result.items.map((user) => (
                  <tr key={user.id} className="border-t border-ink/10 align-top">
                    <td className="p-3">
                      <Link
                        href={`/${locale}/admin/users/${user.id}`}
                        className="font-medium text-ink hover:text-brand"
                      >
                        {user.nameEn}
                      </Link>
                      <div className="text-xs text-ink/50">
                        {user.email}
                        {user.username ? ` · ${user.username}` : ''}
                        {user.employeeNumber ? ` · ${user.employeeNumber}` : ''}
                      </div>
                    </td>
                    <td className="p-3 text-xs">{labels.categories[user.category]}</td>
                    <td className="p-3 text-xs">
                      {user.roles.map((role) => role.code).join(', ') || '—'}
                    </td>
                    <td className="p-3 text-xs">
                      {user.allBranches
                        ? labels.allBranches
                        : user.branches.map((branch) => branch.code).join(', ') || '—'}
                      {user.defaultBranch ? (
                        <div className="text-ink/45">
                          {labels.defaultBranch}: {user.defaultBranch.code}
                        </div>
                      ) : null}
                    </td>
                    <td className="p-3 text-xs">
                      <span
                        className={
                          user.isLocked
                            ? 'text-amber-700'
                            : user.isActive
                              ? 'text-green-700'
                              : 'text-red-700'
                        }
                      >
                        {user.isLocked
                          ? labels.lockedUsers
                          : user.isActive
                            ? labels.activeUsers
                            : labels.inactiveUsers}
                      </span>
                    </td>
                    <td className="p-3 text-xs text-ink/50">
                      {new Date(user.createdAt).toLocaleDateString(locale)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-ink/60">
          <p>
            {labels.showing} {result.items.length} {labels.of} {result.total}
          </p>
          <div className="flex items-center gap-2">
            {result.page > 1 ? (
              <Link
                href={pageHref(result.page - 1)}
                className="rounded border border-ink/15 px-3 py-1.5"
              >
                {labels.previous}
              </Link>
            ) : null}
            <span>
              {result.page} / {result.totalPages}
            </span>
            {result.page < result.totalPages ? (
              <Link
                href={pageHref(result.page + 1)}
                className="rounded border border-ink/15 px-3 py-1.5"
              >
                {labels.next}
              </Link>
            ) : null}
          </div>
        </div>
      </div>
    );
  } catch {
    return <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{labels.loadError}</p>;
  }
}
