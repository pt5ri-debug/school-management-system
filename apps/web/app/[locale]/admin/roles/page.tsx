import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { RoleCreateForm } from '@/components/admin/role-create-form';
import { listPermissions, listRoles } from '@/lib/security/admin';
import { hasPermission } from '@/lib/security/authorization';
import { getServerCsrfToken, getServerSession } from '@/lib/security/server-context';

export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  return { title: getDictionary(locale).admin.userAdmin.rolesTitle };
}

export default async function RolesPage({ params }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const labels = getDictionary(locale).admin.userAdmin;
  if (!hasPermission(context, 'security.role.manage')) {
    return <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{labels.forbidden}</p>;
  }
  const [roles, permissions] = await Promise.all([listRoles(context), listPermissions(context)]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold text-ink">{labels.rolesTitle}</h2>
        <p className="mt-1 text-sm text-ink/60">{labels.rolesSubtitle}</p>
      </div>
      <RoleCreateForm
        csrfToken={await getServerCsrfToken()}
        permissions={permissions}
        labels={labels}
      />
      <div className="overflow-x-auto rounded-2xl border border-ink/10 bg-card shadow-sm">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-ink/5 text-xs uppercase tracking-wide text-ink/55">
            <tr>
              <th className="p-3 text-start">{labels.roleCode}</th>
              <th className="p-3 text-start">{labels.description}</th>
              <th className="p-3 text-start">{labels.permissions}</th>
              <th className="p-3 text-start">{labels.usersCount}</th>
              <th className="p-3 text-start">{labels.status}</th>
            </tr>
          </thead>
          <tbody>
            {roles.map((role) => (
              <tr key={role.id} className="border-t border-ink/10 align-top">
                <td className="p-3">
                  <Link
                    href={`/${locale}/admin/roles/${role.id}`}
                    className="font-medium hover:text-brand"
                  >
                    {role.code}
                  </Link>
                  <div className="text-xs text-ink/50">{role.nameEn}</div>
                </td>
                <td className="p-3 text-xs text-ink/65">{role.description ?? '—'}</td>
                <td className="p-3 text-xs">{role.permissionCodes.length}</td>
                <td className="p-3 text-xs">{role.userCount}</td>
                <td className="p-3 text-xs">
                  {role.isSystem ? labels.systemRole : labels.customRole}
                  {!role.isActive ? ` · ${labels.inactiveRole}` : ''}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
