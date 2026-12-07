import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import type { AuthContext } from '../security/session';
import { HR_AUDIT_ACTIONS, HR_PERMISSIONS } from './constants';
import { assertPermission, getEmployeeForUser, hrError, recordHrAudit } from './shared';

async function assertSelfServiceEnabled(context: AuthContext, branchId: string) {
  const setting = await withSqliteRetry(() =>
    prisma.hrSetting.findFirst({
      where: { organizationId: context.user.organizationId, branchId },
    }),
  );
  if (setting && !setting.allowEmployeeSelfService) {
    throw hrError(
      403,
      'self_service_disabled',
      'Employee self-service is disabled for this branch',
    );
  }
}

export async function getMyHrProfile(context: AuthContext) {
  assertPermission(context, HR_PERMISSIONS.selfView);
  const employee = await getEmployeeForUser(context);
  await assertSelfServiceEnabled(context, employee.branchId);
  const [
    leaveBalances,
    attendance,
    leaveRequests,
    permissionRequests,
    trainingAttendees,
    trainingPlans,
    documents,
    letters,
    evaluations,
  ] = await Promise.all([
    prisma.hrLeaveBalance.findMany({
      where: { organizationId: context.user.organizationId, employeeId: employee.id },
      include: { leaveType: true },
      orderBy: [{ periodKey: 'desc' }, { leaveTypeId: 'asc' }],
    }),
    prisma.hrStaffAttendance.findMany({
      where: { organizationId: context.user.organizationId, employeeId: employee.id },
      orderBy: { attendanceDate: 'desc' },
      take: 60,
    }),
    prisma.hrLeaveRequest.findMany({
      where: { organizationId: context.user.organizationId, employeeId: employee.id },
      include: { leaveType: true, history: true },
      orderBy: { startDate: 'desc' },
    }),
    prisma.hrPermissionRequest.findMany({
      where: { organizationId: context.user.organizationId, employeeId: employee.id },
      orderBy: { requestDate: 'desc' },
    }),
    prisma.hrTrainingAttendee.findMany({
      where: { organizationId: context.user.organizationId, employeeId: employee.id },
      include: { course: true },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.hrTrainingPlan.findMany({
      where: { organizationId: context.user.organizationId, employeeId: employee.id },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.hrEmployeeDocument.findMany({
      where: { organizationId: context.user.organizationId, employeeId: employee.id },
      include: {
        category: true,
        attachment: { select: { id: true, originalName: true, mimeType: true, sizeBytes: true } },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.hrHrLetter.findMany({
      where: {
        organizationId: context.user.organizationId,
        employeeId: employee.id,
        status: { in: ['ISSUED', 'SUPERSEDED'] },
      },
      orderBy: { issuedAt: 'desc' },
    }),
    prisma.hrEvaluation.findMany({
      where: {
        organizationId: context.user.organizationId,
        employeeId: employee.id,
        status: 'APPROVED',
      },
      include: { period: true },
      orderBy: { approvedAt: 'desc' },
    }),
  ]);
  return {
    employee: {
      id: employee.id,
      employeeNumber: employee.employeeNumber,
      nameEn: employee.nameEn,
      nameAr: employee.nameAr,
      branch: employee.branch,
      department: employee.department,
      jobTitle: employee.jobTitle,
      jobGrade: employee.jobGrade,
      employmentType: employee.employmentType,
      employmentStatus: employee.employmentStatus,
      hireDate: employee.hireDate,
      workEmail: employee.workEmail,
      phone: employee.phone,
      workSchedule: employee.workSchedule,
    },
    leaveBalances,
    attendance,
    leaveRequests,
    permissionRequests,
    trainingAttendees,
    trainingPlans,
    documents,
    letters,
    evaluations,
  };
}

export async function prepareMyDocumentDownload(context: AuthContext, documentId: string) {
  assertPermission(context, HR_PERMISSIONS.selfView);
  const document = await withSqliteRetry(() =>
    prisma.hrEmployeeDocument.findFirst({
      where: { id: documentId, organizationId: context.user.organizationId },
      include: { attachment: true, employee: true },
    }),
  );
  if (!document) throw hrError(404, 'document_not_found', 'Document was not found');
  const isOwn = document.employee.userId === context.user.id;
  const canView = hasPermission(context, HR_PERMISSIONS.documentView);
  if (!isOwn && !canView) throw hrError(403, 'forbidden', 'You cannot access this document');
  if (document.isConfidential && !isOwn) {
    assertPermission(context, HR_PERMISSIONS.employeeConfidentialView);
  }
  return document;
}

export async function recordMyDocumentAccess(context: AuthContext, documentId: string) {
  const document = await withSqliteRetry(() =>
    prisma.hrEmployeeDocument.findFirst({
      where: { id: documentId, organizationId: context.user.organizationId },
    }),
  );
  if (!document) return;
  await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      await tx.hrDocumentAccessLog.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: document.branchId,
          employeeId: document.employeeId,
          documentId: document.id,
          actorId: context.user.id,
          action: 'DOWNLOAD',
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: document.branchId,
        action: HR_AUDIT_ACTIONS.employeeDocumentAccessed,
        entityType: 'hr_employee_document',
        entityId: document.id,
        details: { action: 'DOWNLOAD', selfService: true },
      });
    }),
  );
}
