import { hasPermission } from '@/lib/security/authorization';
import {
  PROCUREMENT_ADMIN_PERMISSIONS,
  PROCUREMENT_PERMISSIONS,
} from '@/lib/procurement/constants';
import { requireProcurementPage } from '@/lib/procurement/page-auth';
import { getProcurementPageOptions } from '@/lib/procurement/page-options';
import { getProcurementDashboard } from '@/lib/procurement/settings';
import {
  ProcurementAdminShell,
  type ProcurementPermissions,
} from '@/components/procurement/procurement-admin-shell';

export const dynamic = 'force-dynamic';

export async function ProcurementPage({
  params,
  initialTab,
}: {
  params: Promise<{ locale: string }>;
  initialTab: string;
}) {
  const auth = await requireProcurementPage(params, PROCUREMENT_ADMIN_PERMISSIONS);
  if (!auth.allowed)
    return (
      <p className="p-6 text-sm text-rose-700">
        {auth.dictionary.admin.procurement.messages.forbidden}
      </p>
    );
  const { locale, context, dictionary, csrfToken } = auth;
  const permissions: ProcurementPermissions = {
    dashboardView: hasPermission(context, PROCUREMENT_PERMISSIONS.dashboardView),
    settingsManage: hasPermission(context, PROCUREMENT_PERMISSIONS.settingsManage),
    supplierView: hasPermission(context, PROCUREMENT_PERMISSIONS.supplierView),
    supplierManage: hasPermission(context, PROCUREMENT_PERMISSIONS.supplierManage),
    requisitionView: hasPermission(context, PROCUREMENT_PERMISSIONS.requisitionView),
    requisitionCreate: hasPermission(context, PROCUREMENT_PERMISSIONS.requisitionCreate),
    requisitionApprove: hasPermission(context, PROCUREMENT_PERMISSIONS.requisitionApprove),
    quotationView: hasPermission(context, PROCUREMENT_PERMISSIONS.quotationView),
    quotationManage: hasPermission(context, PROCUREMENT_PERMISSIONS.quotationManage),
    quotationSelect: hasPermission(context, PROCUREMENT_PERMISSIONS.quotationSelect),
    purchaseOrderView: hasPermission(context, PROCUREMENT_PERMISSIONS.purchaseOrderView),
    purchaseOrderCreate: hasPermission(context, PROCUREMENT_PERMISSIONS.purchaseOrderCreate),
    purchaseOrderApprove: hasPermission(context, PROCUREMENT_PERMISSIONS.purchaseOrderApprove),
    receiptView: hasPermission(context, PROCUREMENT_PERMISSIONS.receiptView),
    receiptPost: hasPermission(context, PROCUREMENT_PERMISSIONS.receiptPost),
    receiptException: hasPermission(context, PROCUREMENT_PERMISSIONS.receiptException),
    itemView: hasPermission(context, PROCUREMENT_PERMISSIONS.itemView),
    itemManage: hasPermission(context, PROCUREMENT_PERMISSIONS.itemManage),
    warehouseView: hasPermission(context, PROCUREMENT_PERMISSIONS.warehouseView),
    warehouseManage: hasPermission(context, PROCUREMENT_PERMISSIONS.warehouseManage),
    stockView: hasPermission(context, PROCUREMENT_PERMISSIONS.stockView),
    issueView: hasPermission(context, PROCUREMENT_PERMISSIONS.issueView),
    issueCreate: hasPermission(context, PROCUREMENT_PERMISSIONS.issueCreate),
    issueApprove: hasPermission(context, PROCUREMENT_PERMISSIONS.issueApprove),
    transferView: hasPermission(context, PROCUREMENT_PERMISSIONS.transferView),
    transferManage: hasPermission(context, PROCUREMENT_PERMISSIONS.transferManage),
    adjustmentView: hasPermission(context, PROCUREMENT_PERMISSIONS.adjustmentView),
    adjustmentManage: hasPermission(context, PROCUREMENT_PERMISSIONS.adjustmentManage),
    stocktakeView: hasPermission(context, PROCUREMENT_PERMISSIONS.stocktakeView),
    stocktakeManage: hasPermission(context, PROCUREMENT_PERMISSIONS.stocktakeManage),
    stocktakeApprove: hasPermission(context, PROCUREMENT_PERMISSIONS.stocktakeApprove),
    valuationView: hasPermission(context, PROCUREMENT_PERMISSIONS.valuationView),
    reportView: hasPermission(context, PROCUREMENT_PERMISSIONS.reportView),
    reportExport: hasPermission(context, PROCUREMENT_PERMISSIONS.reportExport),
    assetsView: hasPermission(context, PROCUREMENT_PERMISSIONS.assetsView),
    assetsManage: hasPermission(context, PROCUREMENT_PERMISSIONS.assetsManage),
    assetsAssign: hasPermission(context, PROCUREMENT_PERMISSIONS.assetsAssign),
    assetsMaintain: hasPermission(context, PROCUREMENT_PERMISSIONS.assetsMaintain),
    assetsAudit: hasPermission(context, PROCUREMENT_PERMISSIONS.assetsAudit),
    assetsDispose: hasPermission(context, PROCUREMENT_PERMISSIONS.assetsDispose),
    assetReportView: hasPermission(context, PROCUREMENT_PERMISSIONS.assetReportView),
    assetReportExport: hasPermission(context, PROCUREMENT_PERMISSIONS.assetReportExport),
  };
  const [options, dashboard] = await Promise.all([
    getProcurementPageOptions(context),
    permissions.dashboardView ? getProcurementDashboard(context) : Promise.resolve(undefined),
  ]);
  return (
    <ProcurementAdminShell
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
