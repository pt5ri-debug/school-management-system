import 'server-only';
import type { z } from 'zod';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import type { AuthContext } from '../security/session';
import { HR_AUDIT_ACTIONS, HR_PERMISSIONS } from './constants';
import type {
  attendanceCorrectionRequestSchema,
  attendanceCorrectionReviewSchema,
  attendanceSchema,
} from './schemas';
import {
  accessibleBranchIds,
  assertPermission,
  attendanceMetrics,
  dateOnly,
  dateRangeFilter,
  getEmployee,
  getEmployeeForUser,
  hrError,
  pageParams,
  recordHrAudit,
  requireBranch,
} from './shared';

type AttendanceInput = z.infer<typeof attendanceSchema>;
type CorrectionRequestInput = z.infer<typeof attendanceCorrectionRequestSchema>;
type CorrectionReviewInput = z.infer<typeof attendanceCorrectionReviewSchema>;

const attendanceInclude = {
  employee: { select: { id: true, employeeNumber: true, nameEn: true, nameAr: true } },
  branch: true,
  workSchedule: true,
} as const;

export async function listAttendance(
  context: AuthContext,
  query: {
    branchId?: string;
    employeeId?: string;
    from?: string;
    to?: string;
    status?: string;
    page?: number;
    pageSize?: number;
  } = {},
) {
  assertPermission(context, HR_PERMISSIONS.attendanceView);
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  const { skip, take, page, pageSize } = pageParams(query.page, query.pageSize);
  const where = {
    organizationId: context.user.organizationId,
    branchId: { in: branchIds },
    ...(query.employeeId ? { employeeId: query.employeeId } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(dateRangeFilter(query.from, query.to)
      ? { attendanceDate: dateRangeFilter(query.from, query.to) }
      : {}),
  };
  const [records, total] = await Promise.all([
    prisma.hrStaffAttendance.findMany({
      where,
      include: attendanceInclude,
      orderBy: [{ attendanceDate: 'desc' }, { employeeId: 'asc' }],
      skip,
      take,
    }),
    prisma.hrStaffAttendance.count({ where }),
  ]);
  return { records, total, page, pageSize };
}

export async function listMyAttendance(context: AuthContext, from?: string, to?: string) {
  assertPermission(context, HR_PERMISSIONS.selfView);
  const employee = await getEmployeeForUser(context);
  return prisma.hrStaffAttendance.findMany({
    where: {
      organizationId: context.user.organizationId,
      employeeId: employee.id,
      ...(dateRangeFilter(from, to) ? { attendanceDate: dateRangeFilter(from, to) } : {}),
    },
    include: { workSchedule: true },
    orderBy: { attendanceDate: 'desc' },
    take: 120,
  });
}

function deriveStatus(input: {
  checkInAt: Date | null;
  checkOutAt: Date | null;
  lateMinutes: number;
  earlyDepartureMinutes: number;
}): 'PRESENT' | 'LATE' | 'EARLY_DEPARTURE' | 'PARTIAL' {
  if (input.lateMinutes > 0 && input.earlyDepartureMinutes > 0) return 'PARTIAL';
  if (input.lateMinutes > 0) return 'LATE';
  if (input.earlyDepartureMinutes > 0) return 'EARLY_DEPARTURE';
  if (input.checkInAt && !input.checkOutAt) return 'PARTIAL';
  return 'PRESENT';
}

export async function recordAttendance(context: AuthContext, input: AttendanceInput) {
  assertPermission(context, HR_PERMISSIONS.attendanceManage);
  const employee = await getEmployee(context, input.employeeId);
  const attendanceDate = dateOnly(input.attendanceDate);
  const schedule = input.workScheduleId
    ? await withSqliteRetry(() =>
        prisma.hrWorkSchedule.findFirst({
          where: {
            id: input.workScheduleId ?? undefined,
            organizationId: context.user.organizationId,
            branchId: employee.branchId,
          },
        }),
      )
    : (employee.workSchedule ??
      (await withSqliteRetry(() =>
        prisma.hrWorkSchedule.findFirst({
          where: {
            organizationId: context.user.organizationId,
            branchId: employee.branchId,
            isDefault: true,
            isActive: true,
          },
        }),
      )));
  if (input.workScheduleId && !schedule) {
    throw hrError(400, 'invalid_schedule', 'Work schedule was not found');
  }
  const checkInAt = input.checkInAt ? new Date(input.checkInAt) : null;
  const checkOutAt = input.checkOutAt ? new Date(input.checkOutAt) : null;
  if (!input.status && !checkInAt && !checkOutAt) {
    throw hrError(
      400,
      'attendance_status_required',
      'Provide an attendance status or check-in/check-out times',
    );
  }
  const metrics = attendanceMetrics({
    schedule,
    attendanceDate,
    checkInAt,
    checkOutAt,
  });
  const status =
    input.status ??
    deriveStatus({
      checkInAt,
      checkOutAt,
      lateMinutes: metrics.lateMinutes,
      earlyDepartureMinutes: metrics.earlyDepartureMinutes,
    });
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const duplicate = await tx.hrStaffAttendance.findFirst({
        where: {
          organizationId: context.user.organizationId,
          employeeId: employee.id,
          attendanceDate,
        },
        select: { id: true },
      });
      if (duplicate) {
        throw hrError(
          409,
          'attendance_exists',
          'An attendance record already exists for this employee and date',
        );
      }
      const created = await tx.hrStaffAttendance.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: employee.branchId,
          employeeId: employee.id,
          attendanceDate,
          workScheduleId: schedule?.id ?? null,
          checkInAt,
          checkOutAt,
          status,
          lateMinutes: metrics.lateMinutes,
          earlyDepartureMinutes: metrics.earlyDepartureMinutes,
          overtimeMinutes: input.overtimeMinutes ?? metrics.overtimeMinutes,
          source: input.source ?? 'MANUAL',
          notes: input.notes ?? null,
          recordedBy: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: employee.branchId,
        action: HR_AUDIT_ACTIONS.attendanceRecorded,
        entityType: 'hr_staff_attendance',
        entityId: created.id,
        details: {
          employeeId: employee.id,
          attendanceDate: attendanceDate.toISOString(),
          status,
          source: created.source,
        },
      });
      return created;
    }),
  );
}

export async function requestAttendanceCorrection(
  context: AuthContext,
  input: CorrectionRequestInput,
) {
  const attendance = await withSqliteRetry(() =>
    prisma.hrStaffAttendance.findFirst({
      where: { id: input.attendanceId, organizationId: context.user.organizationId },
      include: { employee: true },
    }),
  );
  if (!attendance) throw hrError(404, 'attendance_not_found', 'Attendance record was not found');
  const canManage = hasPermission(context, HR_PERMISSIONS.attendanceManage);
  const isOwn = attendance.employee.userId === context.user.id;
  if (!canManage && !(isOwn && hasPermission(context, HR_PERMISSIONS.selfRequest))) {
    throw hrError(403, 'forbidden', 'You cannot request a correction for this record');
  }
  await requireBranch(context, attendance.branchId);
  if (!input.requestedCheckInAt && !input.requestedCheckOutAt && !input.requestedStatus) {
    throw hrError(400, 'correction_value_required', 'A corrected value is required');
  }
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const created = await tx.hrAttendanceCorrection.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: attendance.branchId,
          attendanceId: attendance.id,
          employeeId: attendance.employeeId,
          requestedCheckInAt: input.requestedCheckInAt ? new Date(input.requestedCheckInAt) : null,
          requestedCheckOutAt: input.requestedCheckOutAt
            ? new Date(input.requestedCheckOutAt)
            : null,
          requestedStatus: input.requestedStatus ?? null,
          reason: input.reason,
          status: 'SUBMITTED',
          requestedBy: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: attendance.branchId,
        action: HR_AUDIT_ACTIONS.attendanceCorrectionRequested,
        entityType: 'hr_attendance_correction',
        entityId: created.id,
        details: { attendanceId: attendance.id, reason: input.reason },
      });
      return created;
    }),
  );
}

export async function listAttendanceCorrections(
  context: AuthContext,
  query: { branchId?: string; status?: string } = {},
) {
  assertPermission(context, HR_PERMISSIONS.attendanceView);
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  return withSqliteRetry(() =>
    prisma.hrAttendanceCorrection.findMany({
      where: {
        organizationId: context.user.organizationId,
        branchId: { in: branchIds },
        ...(query.status ? { status: query.status } : {}),
      },
      include: { attendance: true, employee: true, branch: true },
      orderBy: { createdAt: 'desc' },
      take: 200,
    }),
  );
}

export async function reviewAttendanceCorrection(
  context: AuthContext,
  input: CorrectionReviewInput,
) {
  assertPermission(context, HR_PERMISSIONS.attendanceCorrectionApprove);
  const correction = await withSqliteRetry(() =>
    prisma.hrAttendanceCorrection.findFirst({
      where: { id: input.correctionId, organizationId: context.user.organizationId },
      include: { attendance: { include: { employee: true } } },
    }),
  );
  if (!correction) throw hrError(404, 'correction_not_found', 'Correction request was not found');
  await requireBranch(context, correction.branchId);
  if (correction.status !== 'SUBMITTED') {
    throw hrError(409, 'correction_already_reviewed', 'This correction was already reviewed');
  }
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const reviewed = await tx.hrAttendanceCorrection.update({
        where: { id: correction.id },
        data: {
          status: input.decision,
          reviewedBy: context.user.id,
          reviewedAt: new Date(),
          reviewNotes: input.reviewNotes,
        },
      });
      let attendance: {
        id: string;
        checkInAt: Date | null;
        checkOutAt: Date | null;
        status: string;
        workScheduleId: string | null;
        attendanceDate: Date;
      } = correction.attendance;
      if (input.decision === 'APPROVED') {
        const checkInAt = correction.requestedCheckInAt ?? attendance.checkInAt;
        const checkOutAt = correction.requestedCheckOutAt ?? attendance.checkOutAt;
        const schedule = attendance.workScheduleId
          ? await tx.hrWorkSchedule.findFirst({
              where: {
                id: attendance.workScheduleId,
                organizationId: context.user.organizationId,
              },
            })
          : null;
        const metrics = attendanceMetrics({
          schedule,
          attendanceDate: attendance.attendanceDate,
          checkInAt,
          checkOutAt,
        });
        const status =
          correction.requestedStatus ??
          deriveStatus({
            checkInAt,
            checkOutAt,
            lateMinutes: metrics.lateMinutes,
            earlyDepartureMinutes: metrics.earlyDepartureMinutes,
          });
        attendance = await tx.hrStaffAttendance.update({
          where: { id: attendance.id },
          data: {
            checkInAt,
            checkOutAt,
            status,
            lateMinutes: metrics.lateMinutes,
            earlyDepartureMinutes: metrics.earlyDepartureMinutes,
            overtimeMinutes: metrics.overtimeMinutes,
            updatedBy: context.user.id,
          },
        });
      }
      await recordHrAudit(tx, {
        context,
        branchId: correction.branchId,
        action: HR_AUDIT_ACTIONS.attendanceCorrectionReviewed,
        entityType: 'hr_attendance_correction',
        entityId: correction.id,
        details: {
          attendanceId: correction.attendanceId,
          decision: input.decision,
          reason: input.reviewNotes,
          before: {
            checkInAt: correction.attendance.checkInAt,
            checkOutAt: correction.attendance.checkOutAt,
            status: correction.attendance.status,
          },
          after: {
            checkInAt: attendance.checkInAt,
            checkOutAt: attendance.checkOutAt,
            status: attendance.status,
          },
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: correction.branchId,
        action: HR_AUDIT_ACTIONS.attendanceCorrected,
        entityType: 'hr_staff_attendance',
        entityId: attendance.id,
        details: { correctionId: correction.id, decision: input.decision },
      });
      return { correction: reviewed, attendance };
    }),
  );
}
