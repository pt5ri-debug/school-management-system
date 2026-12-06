import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { RoleDetailActions } from '@/components/admin/role-detail-actions';
import { listPermissions, listRoles } from '@/lib/security/admin';
import { hasPermission } from '@/lib/security/authorization';
import { getServerCsrfToken, getServerSession } from '@/lib/security/server-context';

export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ locale: string; id: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  return { title: getDictionary(locale).admin.userAdmin.rolesTitle };
}

export default async function RoleDetailPage({ params }: PageProps) {
  const { locale, id } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const labels = getDictionary(locale).admin.userAdmin;
  if (!hasPermission(context, 'security.role.manage')) {
    return <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{labels.forbidden}</p>;
  }
  const [roles, permissions] = await Promise.all([listRoles(context), listPermissions(context)]);
  const role = roles.find((item) => item.id === id);
  if (!role) notFound();

  return (
    <div className="space-y-6">
      <div>
        <Link href={`/${locale}/admin/roles`} className="text-sm text-ink/55 underline">
          {labels.rolesTitle}
        </Link>
        <h2 className="mt-2 text-2xl font-semibold text-ink">{role.code}</h2>
        <p className="mt-1 text-sm text-ink/60">
          {role.nameEn} · {role.nameAr} · {role.userCount} {labels.usersCount}
        </p>
      </div>
      <RoleDetailActions
        locale={locale}
        role={role}
        permissions={permissions}
        csrfToken={await getServerCsrfToken()}
        labels={labels}
        canCopy={hasPermission(context, 'security.role.copy')}
      />
    </div>
  );
}
