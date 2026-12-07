import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { ProfileAdmin } from '@/components/admin/profile-admin';
import { listBranches, listProfiles } from '@/lib/security/admin';
import { hasPermission } from '@/lib/security/authorization';
import { getServerCsrfToken, getServerSession } from '@/lib/security/server-context';

export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  return { title: getDictionary(locale).admin.userAdmin.profilesTitle };
}

export default async function ProfilesPage({ params }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const labels = getDictionary(locale).admin.userAdmin;
  if (!hasPermission(context, 'security.user.profile')) {
    return <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{labels.forbidden}</p>;
  }
  const [profiles, branches] = await Promise.all([
    listProfiles(context),
    hasPermission(context, 'branch.view') ? listBranches(context) : Promise.resolve([]),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold text-ink">{labels.profilesTitle}</h2>
        <p className="mt-1 text-sm text-ink/60">{labels.profilesSubtitle}</p>
      </div>
      <ProfileAdmin
        locale={locale}
        profiles={profiles}
        branches={branches}
        csrfToken={await getServerCsrfToken()}
        labels={labels}
        canCreateUser={hasPermission(context, 'security.user.create')}
      />
    </div>
  );
}
