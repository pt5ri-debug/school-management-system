import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { UserCreateForm } from '@/components/admin/user-create-form';
import { listBranches, listProfiles, listRoles } from '@/lib/security/admin';
import { hasPermission } from '@/lib/security/authorization';
import { getServerCsrfToken, getServerSession } from '@/lib/security/server-context';

export const dynamic = 'force-dynamic';

type PageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  return { title: getDictionary(locale).admin.userAdmin.createTitle };
}

export default async function NewUserPage({ params, searchParams }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const labels = getDictionary(locale).admin.userAdmin;
  if (!hasPermission(context, 'security.user.create')) {
    return <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{labels.forbidden}</p>;
  }

  const [roles, branches, profiles] = await Promise.all([
    hasPermission(context, 'security.role.manage') ? listRoles(context) : Promise.resolve([]),
    hasPermission(context, 'branch.view') ? listBranches(context) : Promise.resolve([]),
    hasPermission(context, 'security.user.profile') ? listProfiles(context) : Promise.resolve([]),
  ]);
  const requestedProfileId = first((await searchParams).profileId);
  const initialProfileId = profiles.some((profile) => profile.id === requestedProfileId)
    ? requestedProfileId
    : undefined;

  return (
    <div className="space-y-6">
      <div>
        <Link href={`/${locale}/admin/users`} className="text-sm text-ink/55 underline">
          {labels.userListTitle}
        </Link>
        <h2 className="mt-2 text-2xl font-semibold text-ink">{labels.createTitle}</h2>
        <p className="mt-1 text-sm text-ink/60">{labels.createSubtitle}</p>
      </div>
      <div className="rounded-2xl border border-ink/10 bg-card p-6 shadow-sm">
        <UserCreateForm
          locale={locale}
          csrfToken={await getServerCsrfToken()}
          roles={roles}
          branches={branches}
          profiles={profiles}
          labels={labels}
          initialProfileId={initialProfileId}
        />
      </div>
    </div>
  );
}
