import 'server-only';
import type { z } from 'zod';
import type { Prisma } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import type { AuthContext } from '../security/session';
import { notifyEmployeeWorkflow } from '../communications/workflow';
import {
  HR_AUDIT_ACTIONS,
  HR_LEAVE_TRANSITIONS,
  HR_PERMISSIONS,
  type HrLeaveStatus,
} from './constants';
import type {
  leaveBalanceSchema,
  leaveRequestSchema,
  leaveTransitionSchema,
  permissionRequestReviewSchema,
  permissionRequestSchema,
} from './schemas';
import {
  accessibleBranchIds,
  assertPermission,
  dateOnly,
  dateRangeFilter,
  getEmployee,
  getEmployeeForUser,
  hrError,
  pageParams,
  periodKeyFromDate,
  recordHrAudit,
  requireBranch,
} from './shared';

type LeaveBalanceInput = z.infer<typeof leaveBalanceSchema>;
type LeaveRequestInput = z.infer<typeof leaveRequestSchema>;
type LeaveTransitionInput = z.infer<typeof leaveTransitionSchema>;
type PermissionRequestInput = z.infer<typeof permissionRequestSchema>;
type PermissionReviewInput = z.infer<typeof permissionRequestReviewSchema>;

const leaveRequestInclude = {
  employee: { select: { id: true, employeeNumber: true, nameEn: true, nameAr: true } },
  leaveType: true,
  branch: true,
  attachment: { select: { id: true, originalName: true, mimeType: true, sizeBytes: true } },
  history: { orderBy: { createdAt: 'desc' as const } },
} as const;

export async function listLeaveBalances(
  context: AuthContext,
  query: { branchId?: string; employeeId?: string; periodKey?: string } = {},
) {
  assertPermission(context, HR_PERMISSIONS.leaveView);
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  return withSqliteRetry(() =>
    prisma.hrLeaveBalance.findMany({
      where: {
        organizationId: context.user.organizationId,
        branchId: { in: branchIds },
        ...(query.employeeId ? { employeeId: query.employeeId } : {}),
        ...(query.periodKey ? { periodKey: query.periodKey } : {}),
      },
      include: {
        employee: { select: { id: true, employeeNumber: true, nameEn: true, nameAr: true } },
        leaveType: true,
        branch: true,
      },
      orderBy: [{ periodKey: 'desc' }, { employeeId: 'asc' }],
    }),
  );
}

export async function setLeaveBalance(context: AuthContext, input: LeaveBalanceInput) {
  assertPermission(context, HR_PERMISSIONS.leaveManage);
  const employee = await getEmployee(context, input.employeeId);
  const leaveType = await withSqliteRetry(() =>
    prisma.hrLeaveType.findFirst({
      where: {
        id: input.leaveTypeId,
        organizationId: context.user.organizationId,
        branchId: employee.branchId,
      },
    }),
  );
  if (!leaveType) throw hrError(400, 'invalid_leave_type', 'Leave type was not found');
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const balance = await tx.hrLeaveBalance.upsert({
        where: {
          organizationId_employeeId_leaveTypeId_periodKey: {
            organizationId: context.user.organizationId,
            employeeId: employee.id,
            leaveTypeId: leaveType.id,
            periodKey: input.periodKey,
          },
        },
        create: {
          organizationId: context.user.organizationId,
          branchId: employee.branchId,
          employeeId: employee.id,
          leaveTypeId: leaveType.id,
          periodKey: input.periodKey,
          entitledDays: input.entitledDays,
          accruedDays: input.accruedDays ?? 0,
          carriedOverDays: input.carriedOverDays ?? 0,
          adjustmentDays: input.adjustmentDays ?? 0,
          createdBy: context.user.id,
        },
        update: {
          entitledDays: input.entitledDays,
          ...(input.accruedDays === undefined ? {} : { accruedDays: input.accruedDays }),
          ...(input.carriedOverDays === undefined
            ? {}
            : { carriedOverDays: input.carriedOverDays }),
          ...(input.adjustmentDays === undefined ? {} : { adjustmentDays: input.adjustmentDays }),
          updatedBy: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: employee.branchId,
        action: HR_AUDIT_ACTIONS.leaveBalanceSet,
        entityType: 'hr_leave_balance',
        entityId: balance.id,
        details: {
          employeeId: employee.id,
          leaveTypeId: leaveType.id,
          periodKey: balance.periodKey,
          entitledDays: balance.entitledDays,
        },
      });
      return balance;
    }),
  );
}

export async function listLeaveRequests(
  context: AuthContext,
  query: {
    branchId?: string;
    employeeId?: string;
    status?: string;
    from?: string;
    to?: string;
    page?: number;
    pageSize?: number;
  } = {},
) {
  assertPermission(context, HR_PERMISSIONS.leaveView);
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  const { skip, take, page, pageSize } = pageParams(query.page, query.pageSize);
  const where = {
    organizationId: context.user.organizationId,
    branchId: { in: branchIds },
    ...(query.employeeId ? { employeeId: query.employeeId } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(dateRangeFilter(query.from, query.to)
      ? { startDate: dateRangeFilter(query.from, query.to) }
      : {}),
  };
  const [requests, total] = await Promise.all([
    prisma.hrLeaveRequest.findMany({
      where,
      include: leaveRequestInclude,
      orderBy: { startDate: 'desc' },
      skip,
      take,
    }),
    prisma.hrLeaveRequest.count({ where }),
  ]);
  return { requests, total, page, pageSize };
}

export async function listMyLeaveRequests(context: AuthContext) {
  assertPermission(context, HR_PERMISSIONS.selfView);
  const employee = await getEmployeeForUser(context);
  const [requests, balances] = await Promise.all([
    prisma.hrLeaveRequest.findMany({
      where: { organizationId: context.user.organizationId, employeeId: employee.id },
      include: { leaveType: true, history: true },
      orderBy: { startDate: 'desc' },
    }),
    prisma.hrLeaveBalance.findMany({
      where: { organizationId: context.user.organizationId, employeeId: employee.id },
      include: { leaveType: true },
      orderBy: { periodKey: 'desc' },
    }),
  ]);
  return { employee, requests, balances };
}

async function findLeavePolicy(
  context: AuthContext,
  employee: { branchId: string; employmentTypeId: string | null },
  leaveTypeId: string,
  startDate: Date,
) {
  const policies = await withSqliteRetry(() =>
    prisma.hrLeavePolicy.findMany({
      where: {
        organizationId: context.user.organizationId,
        branchId: employee.branchId,
        leaveTypeId,
        isActive: true,
        OR: [{ effectiveFrom: null }, { effectiveFrom: { lte: startDate } }],
        AND: [{ OR: [{ effectiveTo: null }, { effectiveTo: { gte: startDate } }] }],
      },
      orderBy: { entitlementDays: 'desc' },
    }),
  );
  return (
    policies.find(
      (policy) =>
        policy.employmentTypeId === employee.employmentTypeId || policy.employmentTypeId === null,
    ) ?? null
  );
}

function availableDays(balance: {
  entitledDays: number;
  accruedDays: number;
  carriedOverDays: number;
  adjustmentDays: number;
  usedDays: number;
  pendingDays: number;
}): number {
  return (
    balance.entitledDays +
    balance.accruedDays +
    balance.carriedOverDays +
    balance.adjustmentDays -
    balance.usedDays -
    balance.pendingDays
  );
}

export async function createLeaveRequest(context: AuthContext, input: LeaveRequestInput) {
  const canManage = hasPermission(context, HR_PERMISSIONS.leaveManage);
  const employee = canManage
    ? await getEmployee(context, input.employeeId)
    : await getEmployeeForUser(context);
  if (!canManage && employee.id !== input.employeeId) {
    throw hrError(403, 'forbidden', 'You can only submit leave for your own employee record');
  }
  if (!canManage && !hasPermission(context, HR_PERMISSIONS.selfRequest)) {
    throw hrError(403, 'forbidden', 'You cannot submit leave requests');
  }
  await requireBranch(context, employee.branchId);
  const leaveType = await withSqliteRetry(() =>
    prisma.hrLeaveType.findFirst({
      where: {
        id: input.leaveTypeId,
        organizationId: context.user.organizationId,
        branchId: employee.branchId,
        isActive: true,
      },
    }),
  );
  if (!leaveType) throw hrError(400, 'invalid_leave_type', 'Leave type was not found');
  const startDate = dateOnly(input.startDate);
  const endDate = dateOnly(input.endDate);
  if (input.isPartialDay && !leaveType.allowPartialDay) {
    throw hrError(400, 'partial_day_not_allowed', 'This leave type does not allow partial days');
  }
  const policy = await findLeavePolicy(context, employee, leaveType.id, startDate);
  if (policy) {
    if (policy.maxConsecutiveDays && input.days > policy.maxConsecutiveDays) {
      throw hrError(400, 'max_consecutive_days', 'Leave exceeds the configured maximum duration');
    }
    const noticeDays = Math.floor(
      (startDate.getTime() - dateOnly(new Date()).getTime()) / 86_400_000,
    );
    if (noticeDays < policy.minNoticeDays) {
      throw hrError(
        400,
        'notice_period',
        'Leave request does not meet the configured notice period',
      );
    }
    if ((policy.requiresDocument || leaveType.requiresDocument) && !input.attachmentId) {
      throw hrError(400, 'document_required', 'Supporting documentation is required');
    }
  } else if (leaveType.requiresDocument && !input.attachmentId) {
    throw hrError(400, 'document_required', 'Supporting documentation is required');
  }
  const periodKey = periodKeyFromDate(startDate);
  const submit = input.submit ?? true;
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const overlap = await tx.hrLeaveRequest.findFirst({
        where: {
          organizationId: context.user.organizationId,
          employeeId: employee.id,
          status: { in: ['SUBMITTED', 'UNDER_REVIEW', 'APPROVED'] },
          startDate: { lte: endDate },
          endDate: { gte: startDate },
        },
        select: { id: true },
      });
      if (overlap) {
        throw hrError(409, 'overlapping_leave', 'An active leave request overlaps this period');
      }
      let balance = await tx.hrLeaveBalance.findFirst({
        where: {
          organizationId: context.user.organizationId,
          employeeId: employee.id,
          leaveTypeId: leaveType.id,
          periodKey,
        },
      });
      if (!balance && policy && policy.entitlementDays > 0) {
        balance = await tx.hrLeaveBalance.create({
          data: {
            organizationId: context.user.organizationId,
            branchId: employee.branchId,
            employeeId: employee.id,
            leaveTypeId: leaveType.id,
            periodKey,
            entitledDays: policy.entitlementDays,
            createdBy: context.user.id,
          },
        });
      }
      if (submit && balance && input.days > availableDays(balance)) {
        throw hrError(409, 'insufficient_leave_balance', 'Leave balance is insufficient');
      }
      const created = await tx.hrLeaveRequest.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: employee.branchId,
          employeeId: employee.id,
          leaveTypeId: leaveType.id,
          startDate,
          endDate,
          isPartialDay: input.isPartialDay ?? false,
          startTime: input.startTime ?? null,
          endTime: input.endTime ?? null,
          days: input.days,
          reason: input.reason,
          status: submit ? 'SUBMITTED' : 'DRAFT',
          submittedBy: submit ? context.user.id : null,
          attachmentId: input.attachmentId ?? null,
          createdBy: context.user.id,
        },
      });
      if (submit && balance) {
        await tx.hrLeaveBalance.update({
          where: { id: balance.id },
          data: { pendingDays: { increment: input.days }, updatedBy: context.user.id },
        });
      }
      await tx.hrLeaveRequestHistory.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: employee.branchId,
          leaveRequestId: created.id,
          fromStatus: null,
          toStatus: created.status,
          reason: 'Leave request created',
          changedBy: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: employee.branchId,
        action: HR_AUDIT_ACTIONS.leaveRequested,
        entityType: 'hr_leave_request',
        entityId: created.id,
        details: {
          employeeId: employee.id,
          leaveTypeId: leaveType.id,
          days: created.days,
          status: created.status,
        },
      });
      return created;
    }),
  );
}

async function applyLeaveBalance(
  tx: Prisma.TransactionClient,
  context: AuthContext,
  request: {
    employeeId: string;
    leaveTypeId: string;
    startDate: Date;
    days: number;
  },
  change: 'submit' | 'approve' | 'reject' | 'cancel-approved' | 'cancel-pending',
) {
  const periodKey = periodKeyFromDate(request.startDate);
  const balance = await tx.hrLeaveBalance.findFirst({
    where: {
      organizationId: context.user.organizationId,
      employeeId: request.employeeId,
      leaveTypeId: request.leaveTypeId,
      periodKey,
    },
  });
  if (!balance) return;
  if (change === 'submit') {
    await tx.hrLeaveBalance.update({
      where: { id: balance.id },
      data: { pendingDays: { increment: request.days }, updatedBy: context.user.id },
    });
  } else if (change === 'approve') {
    if (request.days > availableDays(balance)) {
      throw hrError(409, 'insufficient_leave_balance', 'Leave balance is insufficient');
    }
    await tx.hrLeaveBalance.update({
      where: { id: balance.id },
      data: {
        pendingDays: { decrement: Math.min(balance.pendingDays, request.days) },
        usedDays: { increment: request.days },
        updatedBy: context.user.id,
      },
    });
  } else if (change === 'reject' || change === 'cancel-pending') {
    await tx.hrLeaveBalance.update({
      where: { id: balance.id },
      data: {
        pendingDays: { decrement: Math.min(balance.pendingDays, request.days) },
        updatedBy: context.user.id,
      },
    });
  } else if (change === 'cancel-approved') {
    await tx.hrLeaveBalance.update({
      where: { id: balance.id },
      data: {
        usedDays: { decrement: Math.min(balance.usedDays, request.days) },
        updatedBy: context.user.id,
      },
    });
  }
}

export async function transitionLeaveRequest(context: AuthContext, input: LeaveTransitionInput) {
  const request = await withSqliteRetry(() =>
    prisma.hrLeaveRequest.findFirst({
      where: { id: input.leaveRequestId, organizationId: context.user.organizationId },
      include: { employee: true },
    }),
  );
  if (!request) throw hrError(404, 'leave_request_not_found', 'Leave request was not found');
  await requireBranch(context, request.branchId);
  const isOwn = request.employee.userId === context.user.id;
  const canApprove = hasPermission(context, HR_PERMISSIONS.leaveApprove);
  const canManage = hasPermission(context, HR_PERMISSIONS.leaveManage);
  if (['APPROVED', 'REJECTED'].includes(input.status)) {
    if (!canApprove) throw hrError(403, 'forbidden', 'You cannot approve or reject leave');
  } else if (!canManage && !(isOwn && hasPermission(context, HR_PERMISSIONS.selfRequest))) {
    throw hrError(403, 'forbidden', 'You cannot change this leave request');
  }
  const from = request.status as HrLeaveStatus;
  const allowed = HR_LEAVE_TRANSITIONS[from] ?? [];
  if (!allowed.includes(input.status)) {
    throw hrError(
      409,
      'invalid_leave_transition',
      `Leave cannot move from ${from} to ${input.status}`,
    );
  }
  if (input.status === 'REJECTED' && !input.reason) {
    throw hrError(400, 'reason_required', 'A rejection reason is required');
  }
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      if (input.status === 'SUBMITTED' && from === 'DRAFT') {
        await applyLeaveBalance(tx, context, request, 'submit');
      } else if (input.status === 'APPROVED') {
        await applyLeaveBalance(tx, context, request, 'approve');
      } else if (input.status === 'REJECTED') {
        await applyLeaveBalance(tx, context, request, 'reject');
      } else if (input.status === 'CANCELLED') {
        await applyLeaveBalance(
          tx,
          context,
          request,
          from === 'APPROVED' ? 'cancel-approved' : 'cancel-pending',
        );
      }
      const updated = await tx.hrLeaveRequest.update({
        where: { id: request.id },
        data: {
          status: input.status,
          ...(input.status === 'SUBMITTED'
            ? { submittedBy: context.user.id, updatedBy: context.user.id }
            : {}),
          ...(input.status === 'APPROVED' || input.status === 'REJECTED'
            ? {
                reviewedBy: context.user.id,
                reviewedAt: new Date(),
                rejectionReason: input.status === 'REJECTED' ? (input.reason ?? null) : null,
                updatedBy: context.user.id,
              }
            : {}),
          ...(input.status === 'CANCELLED'
            ? { cancelledAt: new Date(), updatedBy: context.user.id }
            : {}),
          ...(input.status === 'COMPLETED'
            ? {
                returnToWorkDate: input.returnToWorkDate ? dateOnly(input.returnToWorkDate) : null,
                updatedBy: context.user.id,
              }
            : {}),
        },
      });
      await tx.hrLeaveRequestHistory.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: request.branchId,
          leaveRequestId: request.id,
          fromStatus: from,
          toStatus: input.status,
          reason: input.reason ?? null,
          changedBy: context.user.id,
        },
      });
      if (['APPROVED', 'REJECTED'].includes(input.status)) {
        await notifyEmployeeWorkflow(tx, {
          organizationId: context.user.organizationId,
          branchId: request.branchId,
          employeeId: request.employeeId,
          category: 'HR',
          priority: input.status === 'REJECTED' ? 'HIGH' : 'NORMAL',
          titleEn:
            input.status === 'APPROVED' ? 'Leave request approved' : 'Leave request rejected',
          titleAr: input.status === 'APPROVED' ? 'تم اعتماد طلب الإجازة' : 'تم رفض طلب الإجازة',
          bodyEn: `Your leave request was ${input.status.toLowerCase()}.`,
          bodyAr: `تم ${input.status === 'APPROVED' ? 'اعتماد' : 'رفض'} طلب الإجازة.`,
          entityType: 'HrLeaveRequest',
          entityId: request.id,
          actionUrl: '/hr',
          dedupeKey: `hr-leave:${request.id}:${input.status}:${context.user.id}`,
        });
      }
      await recordHrAudit(tx, {
        context,
        branchId: request.branchId,
        action:
          input.status === 'CANCELLED'
            ? HR_AUDIT_ACTIONS.leaveCancelled
            : input.status === 'APPROVED' || input.status === 'REJECTED'
              ? HR_AUDIT_ACTIONS.leaveReviewed
              : HR_AUDIT_ACTIONS.leaveRequested,
        entityType: 'hr_leave_request',
        entityId: request.id,
        details: { from, to: input.status, reason: input.reason ?? null },
      });
      return updated;
    }),
  );
}

export async function listPermissionRequests(
  context: AuthContext,
  query: { branchId?: string; status?: string } = {},
) {
  assertPermission(context, HR_PERMISSIONS.leaveView);
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  return withSqliteRetry(() =>
    prisma.hrPermissionRequest.findMany({
      where: {
        organizationId: context.user.organizationId,
        branchId: { in: branchIds },
        ...(query.status ? { status: query.status } : {}),
      },
      include: {
        employee: { select: { id: true, employeeNumber: true, nameEn: true, nameAr: true } },
        branch: true,
      },
      orderBy: { requestDate: 'desc' },
      take: 200,
    }),
  );
}

export async function createPermissionRequest(context: AuthContext, input: PermissionRequestInput) {
  const canManage = hasPermission(context, HR_PERMISSIONS.leaveManage);
  const employee = canManage
    ? await getEmployee(context, input.employeeId)
    : await getEmployeeForUser(context);
  if (!canManage && employee.id !== input.employeeId) {
    throw hrError(403, 'forbidden', 'You can only submit a permission request for yourself');
  }
  if (!canManage && !hasPermission(context, HR_PERMISSIONS.selfRequest)) {
    throw hrError(403, 'forbidden', 'You cannot submit permission requests');
  }
  await requireBranch(context, employee.branchId);
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const created = await tx.hrPermissionRequest.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: employee.branchId,
          employeeId: employee.id,
          requestType: input.requestType,
          requestDate: dateOnly(input.requestDate),
          startTime: input.startTime,
          endTime: input.endTime,
          minutes: input.minutes,
          reason: input.reason,
          status: 'SUBMITTED',
          createdBy: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: employee.branchId,
        action: HR_AUDIT_ACTIONS.permissionRequested,
        entityType: 'hr_permission_request',
        entityId: created.id,
        details: {
          employeeId: employee.id,
          requestType: input.requestType,
          minutes: input.minutes,
        },
      });
      return created;
    }),
  );
}

export async function reviewPermissionRequest(context: AuthContext, input: PermissionReviewInput) {
  assertPermission(context, HR_PERMISSIONS.leaveApprove);
  const request = await withSqliteRetry(() =>
    prisma.hrPermissionRequest.findFirst({
      where: { id: input.permissionRequestId, organizationId: context.user.organizationId },
    }),
  );
  if (!request)
    throw hrError(404, 'permission_request_not_found', 'Permission request was not found');
  await requireBranch(context, request.branchId);
  if (!['SUBMITTED', 'UNDER_REVIEW'].includes(request.status)) {
    throw hrError(409, 'permission_request_already_reviewed', 'This request was already reviewed');
  }
  if (!['APPROVED', 'REJECTED', 'CANCELLED'].includes(input.status)) {
    throw hrError(
      400,
      'invalid_status',
      'Review decision must be approved, rejected, or cancelled',
    );
  }
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const updated = await tx.hrPermissionRequest.update({
        where: { id: request.id },
        data: {
          status: input.status,
          reviewedBy: context.user.id,
          reviewedAt: new Date(),
          rejectionReason: input.status === 'REJECTED' ? input.reason : null,
          updatedBy: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: request.branchId,
        action: HR_AUDIT_ACTIONS.permissionReviewed,
        entityType: 'hr_permission_request',
        entityId: request.id,
        details: { from: request.status, to: input.status, reason: input.reason },
      });
      return updated;
    }),
  );
}
