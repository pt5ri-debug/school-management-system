import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { listPermissions } from '@/lib/security/admin';
import { hasPermission } from '@/lib/security/authorization';
import { getServerSession } from '@/lib/security/server-context';

export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  return { title: getDictionary(locale).admin.userAdmin.permissionsTitle };
}

export default async function PermissionsPage({ params }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const labels = getDictionary(locale).admin.userAdmin;
  if (!hasPermission(context, 'security.role.manage')) {
    return <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{labels.forbidden}</p>;
  }
  const permissions = await listPermissions(context);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold text-ink">{labels.permissionsTitle}</h2>
        <p className="mt-1 text-sm text-ink/60">{labels.permissionsSubtitle}</p>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-ink/10 bg-card shadow-sm">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-ink/5 text-xs uppercase tracking-wide text-ink/55">
            <tr>
              <th className="p-3 text-start">{labels.permissionCode}</th>
              <th className="p-3 text-start">{labels.module}</th>
              <th className="p-3 text-start">{labels.action}</th>
              <th className="p-3 text-start">{labels.scope}</th>
              <th className="p-3 text-start">{labels.description}</th>
            </tr>
          </thead>
          <tbody>
            {permissions.map((permission) => (
              <tr key={permission.code} className="border-t border-ink/10 align-top">
                <td className="p-3 font-mono text-xs">{permission.code}</td>
                <td className="p-3 text-xs">{permission.module}</td>
                <td className="p-3 text-xs">{permission.action}</td>
                <td className="p-3 text-xs">
                  {permission.scope === 'branch' ? labels.branchScope : labels.organizationScope}
                </td>
                <td className="p-3 text-xs text-ink/65">
                  {locale === 'ar' ? permission.nameAr : permission.nameEn}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
