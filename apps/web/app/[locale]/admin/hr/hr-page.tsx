import { hasPermission } from '@/lib/security/authorization';
import { HR_ADMIN_PERMISSIONS, HR_PERMISSIONS } from '@/lib/hr/constants';
import { requireHrPage } from '@/lib/hr/page-auth';
import { getHrPageOptions } from '@/lib/hr/page-options';
import { getHrDashboard } from '@/lib/hr/settings';
import { HrAdminShell } from '@/components/hr/hr-admin-shell';

export const dynamic = 'force-dynamic';

export async function HrPage({
  params,
  initialTab,
  employeeId,
  createMode,
}: {
  params: Promise<{ locale: string }>;
  initialTab: string;
  employeeId?: string;
  createMode?: boolean;
}) {
  const auth = await requireHrPage(params, HR_ADMIN_PERMISSIONS);
  if (!auth.allowed) {
    return (
      <p className="p-6 text-sm text-rose-700">{auth.dictionary.admin.hr.messages.forbidden}</p>
    );
  }
  const { locale, context, dictionary, csrfToken } = auth;
  const permissions = {
    dashboardView: hasPermission(context, HR_PERMISSIONS.dashboardView),
    settingsManage: hasPermission(context, HR_PERMISSIONS.settingsManage),
    employeeView: hasPermission(context, HR_PERMISSIONS.employeeView),
    employeeCreate: hasPermission(context, HR_PERMISSIONS.employeeCreate),
    employeeUpdate: hasPermission(context, HR_PERMISSIONS.employeeUpdate),
    employeeConfidentialView: hasPermission(context, HR_PERMISSIONS.employeeConfidentialView),
    contractManage: hasPermission(context, HR_PERMISSIONS.contractManage),
    assignmentManage: hasPermission(context, HR_PERMISSIONS.assignmentManage),
    attendanceView: hasPermission(context, HR_PERMISSIONS.attendanceView),
    attendanceManage: hasPermission(context, HR_PERMISSIONS.attendanceManage),
    attendanceCorrectionApprove: hasPermission(context, HR_PERMISSIONS.attendanceCorrectionApprove),
    leaveView: hasPermission(context, HR_PERMISSIONS.leaveView),
    leaveManage: hasPermission(context, HR_PERMISSIONS.leaveManage),
    leaveApprove: hasPermission(context, HR_PERMISSIONS.leaveApprove),
    evaluationView: hasPermission(context, HR_PERMISSIONS.evaluationView),
    evaluationManage: hasPermission(context, HR_PERMISSIONS.evaluationManage),
    evaluationConfidentialView: hasPermission(context, HR_PERMISSIONS.evaluationConfidentialView),
    trainingView: hasPermission(context, HR_PERMISSIONS.trainingView),
    trainingManage: hasPermission(context, HR_PERMISSIONS.trainingManage),
    documentView: hasPermission(context, HR_PERMISSIONS.documentView),
    documentManage: hasPermission(context, HR_PERMISSIONS.documentManage),
    requestView: hasPermission(context, HR_PERMISSIONS.requestView),
    requestManage: hasPermission(context, HR_PERMISSIONS.requestManage),
    letterIssue: hasPermission(context, HR_PERMISSIONS.letterIssue),
    teacherManage: hasPermission(context, HR_PERMISSIONS.teacherManage),
    reportView: hasPermission(context, HR_PERMISSIONS.reportView),
    reportExport: hasPermission(context, HR_PERMISSIONS.reportExport),
    selfView: hasPermission(context, HR_PERMISSIONS.selfView),
    selfRequest: hasPermission(context, HR_PERMISSIONS.selfRequest),
  };
  const [options, dashboard] = await Promise.all([
    getHrPageOptions(context),
    permissions.dashboardView ? getHrDashboard(context) : Promise.resolve(undefined),
  ]);
  return (
    <HrAdminShell
      locale={locale}
      dictionary={dictionary}
      options={options}
      csrfToken={csrfToken ?? ''}
      permissions={permissions}
      initialTab={initialTab}
      employeeId={employeeId}
      createMode={createMode}
      dashboard={dashboard as Record<string, unknown> | undefined}
    />
  );
}
