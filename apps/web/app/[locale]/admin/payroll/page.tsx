import { hasPermission } from '@/lib/security/authorization';
import { PAYROLL_ADMIN_PERMISSIONS, PAYROLL_PERMISSIONS } from '@/lib/payroll/constants';
import { requirePayrollPage } from '@/lib/payroll/page-auth';
import { getPayrollDashboard, getPayrollPageOptions } from '@/lib/payroll/settings';
import { PayrollAdminShell } from '@/components/payroll/payroll-admin-shell';

export const dynamic = 'force-dynamic';

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const auth = await requirePayrollPage(params, PAYROLL_ADMIN_PERMISSIONS);
  if (!auth.allowed) {
    return (
      <p className="p-6 text-sm text-rose-700">
        {auth.dictionary.admin.payroll.messages.forbidden}
      </p>
    );
  }
  const { locale, context, dictionary, csrfToken } = auth;
  const permissions = {
    dashboardView: hasPermission(context, PAYROLL_PERMISSIONS.dashboardView),
    settingsManage: hasPermission(context, PAYROLL_PERMISSIONS.settingsManage),
    structureManage: hasPermission(context, PAYROLL_PERMISSIONS.structureManage),
    salaryView: hasPermission(context, PAYROLL_PERMISSIONS.salaryView),
    salaryModify: hasPermission(context, PAYROLL_PERMISSIONS.salaryModify),
    process: hasPermission(context, PAYROLL_PERMISSIONS.process),
    review: hasPermission(context, PAYROLL_PERMISSIONS.review),
    approve: hasPermission(context, PAYROLL_PERMISSIONS.approve),
    finalize: hasPermission(context, PAYROLL_PERMISSIONS.finalize),
    reopen: hasPermission(context, PAYROLL_PERMISSIONS.reopen),
    adjustmentManage: hasPermission(context, PAYROLL_PERMISSIONS.adjustmentManage),
    adjustmentApprove: hasPermission(context, PAYROLL_PERMISSIONS.adjustmentApprove),
    payslipView: hasPermission(context, PAYROLL_PERMISSIONS.payslipView),
    payslipGenerate: hasPermission(context, PAYROLL_PERMISSIONS.payslipGenerate),
    paymentInitiate: hasPermission(context, PAYROLL_PERMISSIONS.paymentInitiate),
    reportView: hasPermission(context, PAYROLL_PERMISSIONS.reportView),
    reportExport: hasPermission(context, PAYROLL_PERMISSIONS.reportExport),
    selfView: hasPermission(context, PAYROLL_PERMISSIONS.selfView),
  };
  const [options, dashboard] = await Promise.all([
    getPayrollPageOptions(context),
    permissions.dashboardView ? getPayrollDashboard(context) : Promise.resolve(undefined),
  ]);
  return (
    <PayrollAdminShell
      locale={locale}
      dictionary={dictionary}
      options={options}
      csrfToken={csrfToken ?? ''}
      permissions={permissions}
      initialTab="overview"
      dashboard={dashboard as unknown as Record<string, unknown> | undefined}
    />
  );
}
