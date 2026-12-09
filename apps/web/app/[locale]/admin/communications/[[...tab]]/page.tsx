import { notFound } from 'next/navigation';
import { isLocale } from '@sms/i18n';
import { prisma } from '@/lib/db';
import { hasPermission } from '@/lib/security/authorization';
import { requireCommunicationsPage } from '@/lib/communications/page-auth';
import { COMMUNICATIONS_PERMISSIONS } from '@/lib/communications/constants';
import { accessibleBranchIds } from '@/lib/communications/shared';
import { CommunicationsAdminShell } from '@/components/communications/communications-admin-shell';

export const dynamic = 'force-dynamic';

type PageProps = {
  params: Promise<{ locale: string; tab?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function CommunicationsAdminPage({ params, searchParams }: PageProps) {
  const { locale, tab } = await params;
  if (!isLocale(locale)) notFound();
  const query = await searchParams;
  const auth = await requireCommunicationsPage(
    Promise.resolve({ locale }),
    [
      COMMUNICATIONS_PERMISSIONS.dashboardView,
      COMMUNICATIONS_PERMISSIONS.announcementView,
      COMMUNICATIONS_PERMISSIONS.requestView,
      COMMUNICATIONS_PERMISSIONS.eventManage,
      COMMUNICATIONS_PERMISSIONS.reportView,
      COMMUNICATIONS_PERMISSIONS.settingsManage,
      COMMUNICATIONS_PERMISSIONS.templateManage,
    ],
    Promise.resolve(query),
  );
  if (!auth.allowed) {
    return (
      <section className="mx-auto max-w-4xl px-4 py-16 sm:px-6">
        <p className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
          {auth.dictionary.admin.communications.messages.forbidden}
        </p>
      </section>
    );
  }
  const branchIds = await accessibleBranchIds(auth.context);
  const branches = await prisma.branch.findMany({
    where: {
      organizationId: auth.context.user.organizationId,
      isActive: true,
      id: { in: branchIds },
    },
    orderBy: { nameEn: 'asc' },
    select: { id: true, nameEn: true, nameAr: true },
  });
  if (branches.length === 0) {
    return (
      <section className="mx-auto max-w-4xl px-4 py-16 sm:px-6">
        <p className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-800">
          {auth.dictionary.admin.communications.messages.forbidden}
        </p>
      </section>
    );
  }
  const requestedBranch =
    typeof query.branchId === 'string' ? query.branchId : auth.context.user.defaultBranchId;
  const initialBranchId = branches.some((branch) => branch.id === requestedBranch)
    ? (requestedBranch ?? branches[0]?.id ?? '')
    : (branches[0]?.id ?? '');
  const permissions = {
    dashboardView: hasPermission(auth.context, COMMUNICATIONS_PERMISSIONS.dashboardView),
    announcementView: hasPermission(auth.context, COMMUNICATIONS_PERMISSIONS.announcementView),
    announcementCreate: hasPermission(auth.context, COMMUNICATIONS_PERMISSIONS.announcementCreate),
    announcementPublish: hasPermission(
      auth.context,
      COMMUNICATIONS_PERMISSIONS.announcementPublish,
    ),
    templateManage: hasPermission(auth.context, COMMUNICATIONS_PERMISSIONS.templateManage),
    eventManage: hasPermission(auth.context, COMMUNICATIONS_PERMISSIONS.eventManage),
    requestView: hasPermission(auth.context, COMMUNICATIONS_PERMISSIONS.requestView),
    requestManage: hasPermission(auth.context, COMMUNICATIONS_PERMISSIONS.requestManage),
    reportView: hasPermission(auth.context, COMMUNICATIONS_PERMISSIONS.reportView),
    auditView: hasPermission(auth.context, COMMUNICATIONS_PERMISSIONS.auditView),
    settingsManage: hasPermission(auth.context, COMMUNICATIONS_PERMISSIONS.settingsManage),
  };
  return (
    <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <CommunicationsAdminShell
        locale={locale}
        labels={auth.dictionary.admin.communications}
        csrfToken={auth.csrfToken ?? ''}
        branches={branches}
        initialBranchId={initialBranchId}
        currentUserId={auth.context.user.id}
        initialTab={tab?.[0] ?? 'overview'}
        permissions={permissions}
      />
    </section>
  );
}
