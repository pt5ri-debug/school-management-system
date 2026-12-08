import { hasPermission } from '@/lib/security/authorization';
import {
  FACILITIES_ADMIN_PERMISSIONS,
  FACILITIES_PERMISSIONS,
  MAINTENANCE_PERMISSIONS,
} from '@/lib/facilities/constants';
import { requireFacilitiesPage } from '@/lib/facilities/page-auth';
import { getFacilityOptions } from '@/lib/facilities/settings';
import { getMaintenanceDashboard } from '@/lib/facilities/reports';
import {
  FacilitiesAdminShell,
  type FacilitiesPermissions,
} from '@/components/facilities/facilities-admin-shell';

export const dynamic = 'force-dynamic';

export async function FacilitiesPage({
  params,
  initialTab,
}: {
  params: Promise<{ locale: string }>;
  initialTab: string;
}) {
  const auth = await requireFacilitiesPage(params, FACILITIES_ADMIN_PERMISSIONS);
  if (!auth.allowed) {
    return (
      <p className="p-6 text-sm text-rose-700">{auth.dictionary.admin.facilities.common.error}</p>
    );
  }
  const { locale, context, dictionary, csrfToken } = auth;
  const permissions: FacilitiesPermissions = {
    dashboardView: hasPermission(context, MAINTENANCE_PERMISSIONS.dashboardView),
    facilitiesView: hasPermission(context, FACILITIES_PERMISSIONS.view),
    facilitiesManage: hasPermission(context, FACILITIES_PERMISSIONS.manage),
    restrictionView: hasPermission(context, FACILITIES_PERMISSIONS.restrictionView),
    restrictionRecord: hasPermission(context, FACILITIES_PERMISSIONS.restrictionRecord),
    restrictionClear: hasPermission(context, FACILITIES_PERMISSIONS.restrictionClear),
    availabilityManage: hasPermission(context, FACILITIES_PERMISSIONS.availabilityManage),
    requestView: hasPermission(context, MAINTENANCE_PERMISSIONS.requestView),
    requestCreate: hasPermission(context, MAINTENANCE_PERMISSIONS.requestCreate),
    requestReview: hasPermission(context, MAINTENANCE_PERMISSIONS.requestReview),
    requestApprove: hasPermission(context, MAINTENANCE_PERMISSIONS.requestApprove),
    workOrderView: hasPermission(context, MAINTENANCE_PERMISSIONS.workOrderView),
    workOrderManage: hasPermission(context, MAINTENANCE_PERMISSIONS.workOrderManage),
    workOrderAssign: hasPermission(context, MAINTENANCE_PERMISSIONS.workOrderAssign),
    workOrderComplete: hasPermission(context, MAINTENANCE_PERMISSIONS.workOrderComplete),
    workOrderVerify: hasPermission(context, MAINTENANCE_PERMISSIONS.workOrderVerify),
    workOrderClose: hasPermission(context, MAINTENANCE_PERMISSIONS.workOrderClose),
    workOrderReopen: hasPermission(context, MAINTENANCE_PERMISSIONS.workOrderReopen),
    preventiveManage: hasPermission(context, MAINTENANCE_PERMISSIONS.preventiveManage),
    inspectionView: hasPermission(context, MAINTENANCE_PERMISSIONS.inspectionView),
    inspectionPerform: hasPermission(context, MAINTENANCE_PERMISSIONS.inspectionPerform),
    materialsRequest: hasPermission(context, MAINTENANCE_PERMISSIONS.materialsRequest),
    contractorManage: hasPermission(context, MAINTENANCE_PERMISSIONS.contractorManage),
    contractManage: hasPermission(context, MAINTENANCE_PERMISSIONS.contractManage),
    costView: hasPermission(context, MAINTENANCE_PERMISSIONS.costView),
    costManage: hasPermission(context, MAINTENANCE_PERMISSIONS.costManage),
    teamManage: hasPermission(context, MAINTENANCE_PERMISSIONS.teamManage),
    reportView: hasPermission(context, MAINTENANCE_PERMISSIONS.reportView),
    reportExport: hasPermission(context, MAINTENANCE_PERMISSIONS.reportExport),
    settingsManage: hasPermission(context, MAINTENANCE_PERMISSIONS.settingsManage),
    attachmentView: hasPermission(context, MAINTENANCE_PERMISSIONS.attachmentView),
  };
  const [options, dashboard] = await Promise.all([
    getFacilityOptions(context),
    permissions.dashboardView ? getMaintenanceDashboard(context) : Promise.resolve(undefined),
  ]);
  return (
    <FacilitiesAdminShell
      locale={locale}
      dictionary={dictionary}
      options={options}
      csrfToken={csrfToken ?? ''}
      permissions={permissions}
      initialTab={initialTab}
      dashboard={dashboard as Record<string, unknown> | undefined}
    />
  );
}
