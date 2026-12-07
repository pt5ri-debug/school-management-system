import 'server-only';
import type { Prisma } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { SECURITY_AUDIT_ACTIONS } from '../security/constants';
import type { AuthContext } from '../security/session';
import { getCalendarState, isWorkingDate, listEligibleEnrollments } from './calendar';
import {
  ATTENDANCE_STATUSES,
  type AttendanceRegisterStatus,
  type AttendanceStatus,
} from './constants';
import {
  dateKey,
  dateOnly,
  isSameOrAfter,
  isSameOrBefore,
  parseTime,
  timeToMinutes,
} from './dates';
import { notifyAttendanceStatus } from './notifications';
import type {
  BulkMarkInput,
  OpenRegisterInput,
  RegisterActionInput,
  UpdateRecordInput,
} from './schemas';
import {
  assertAcademicYear,
  assertBranch,
  assertSection,
  badRequest,
  conflict,
  getOrCreateConfig,
  handleWriteError,
  normalizePage,
  notFound,
  recordAttendanceAudit,
  requirePermissionForService,
  toPage,
  type Page,
} from './shared';

type Client = Prisma.TransactionClient;

export interface AttendanceRecordView {
  id: string;
  studentId: string;
  studentNumber: string;
  nameEn: string;
  nameAr: string | null;
  status: AttendanceStatus;
  arrivalTime: string | null;
  earlyDepartureTime: string | null;
  lateMinutes: number | null;
  earlyLeaveMinutes: number | null;
  remarks: string | null;
  recordedBy: string | null;
  recordedAt: string | null;
  updatedAt: string;
  version: number;
  excuseStatus: string | null;
}

export interface AttendanceRegisterView {
  id: string;
  branchId: string;
  branchNameEn: string;
  branchNameAr: string;
  academicYearId: string;
  academicYearName: string;
  gradeId: string;
  gradeNameEn: string;
  gradeNameAr: string;
  sectionId: string;
  sectionNameEn: string;
  sectionNameAr: string;
  attendanceDate: string;
  mode: string;
  status: AttendanceRegisterStatus;
  isException: boolean;
  exceptionReason: string | null;
  expectedCount: number;
  recordedCount: number;
  missingCount: number;
  version: number;
  submittedAt: string | null;
  finalizedAt: string | null;
  reopenedAt: string | null;
  reopenReason: string | null;
  records: AttendanceRecordView[];
}

export interface RegisterListQuery {
  branchId?: string;
  academicYearId?: string;
  gradeId?: string;
  sectionId?: string;
  status?: AttendanceRegisterStatus;
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
}

const registerInclude = {
  branch: true,
  academicYear: true,
  grade: true,
  section: true,
  records: {
    include: {
      student: { include: { personProfile: true } },
      excuses: {
        where: { status: { in: ['SUBMITTED', 'UNDER_REVIEW', 'APPROVED'] } },
        orderBy: { createdAt: 'desc' as const },
        take: 1,
      },
    },
    orderBy: [{ student: { personProfile: { nameEn: 'asc' as const } } }],
  },
};

type RegisterWithRelations = Prisma.AttendanceRegisterGetPayload<{
  include: typeof registerInclude;
}>;

function registerView(register: RegisterWithRelations): AttendanceRegisterView {
  const missingCount = register.records.filter((record) => record.status === 'NOT_RECORDED').length;
  return {
    id: register.id,
    branchId: register.branchId,
    branchNameEn: register.branch.nameEn,
    branchNameAr: register.branch.nameAr,
    academicYearId: register.academicYearId,
    academicYearName: register.academicYear.name,
    gradeId: register.gradeId,
    gradeNameEn: register.grade.nameEn,
    gradeNameAr: register.grade.nameAr,
    sectionId: register.sectionId,
    sectionNameEn: register.section.nameEn,
    sectionNameAr: register.section.nameAr,
    attendanceDate: dateKey(register.attendanceDate),
    mode: register.mode,
    status: register.status as AttendanceRegisterStatus,
    isException: register.isException,
    exceptionReason: register.exceptionReason,
    expectedCount: register.expectedCount,
    recordedCount: register.recordedCount,
    missingCount,
    version: register.version,
    submittedAt: register.submittedAt?.toISOString() ?? null,
    finalizedAt: register.finalizedAt?.toISOString() ?? null,
    reopenedAt: register.reopenedAt?.toISOString() ?? null,
    reopenReason: register.reopenReason,
    records: register.records.map((record) => ({
      id: record.id,
      studentId: record.studentId,
      studentNumber: record.student.studentNumber,
      nameEn: record.student.personProfile.nameEn,
      nameAr: record.student.personProfile.nameAr,
      status: record.status as AttendanceStatus,
      arrivalTime: record.arrivalTime,
      earlyDepartureTime: record.earlyDepartureTime,
      lateMinutes: record.lateMinutes,
      earlyLeaveMinutes: record.earlyLeaveMinutes,
      remarks: record.remarks,
      recordedBy: record.recordedBy,
      recordedAt: record.recordedAt?.toISOString() ?? null,
      updatedAt: record.updatedAt.toISOString(),
      version: record.version,
      excuseStatus: record.excuses[0]?.status ?? null,
    })),
  };
}

async function loadRegister(context: AuthContext, registerId: string) {
  const register = await withSqliteRetry(() =>
    prisma.attendanceRegister.findFirst({
      where: { id: registerId, organizationId: context.user.organizationId },
      include: registerInclude,
    }),
  );
  if (!register) throw notFound('Attendance register was not found');
  if (!context.allBranches && !context.branchIds.has(register.branchId)) {
    throw notFound('Attendance register was not found');
  }
  return register;
}

export async function getRegister(
  context: AuthContext,
  registerId: string,
): Promise<AttendanceRegisterView> {
  requirePermissionForService(context, 'attendance.register.view');
  return registerView(await loadRegister(context, registerId));
}

async function syncEligibleStudents(
  tx: Client,
  context: AuthContext,
  register: {
    id: string;
    organizationId: string;
    branchId: string;
    academicYearId: string;
    gradeId: string;
    sectionId: string;
    attendanceDate: Date;
  },
): Promise<number> {
  const eligible = await listEligibleEnrollments(tx, {
    organizationId: context.user.organizationId,
    branchId: register.branchId,
    academicYearId: register.academicYearId,
    sectionId: register.sectionId,
    date: register.attendanceDate,
  });
  const existing = await tx.attendanceRecord.findMany({
    where: { organizationId: context.user.organizationId, registerId: register.id },
    select: { studentId: true },
  });
  const existingStudents = new Set(existing.map((record) => record.studentId));
  let added = 0;
  for (const enrollment of eligible) {
    if (existingStudents.has(enrollment.studentId)) continue;
    await tx.attendanceRecord.create({
      data: {
        organizationId: context.user.organizationId,
        branchId: register.branchId,
        academicYearId: register.academicYearId,
        gradeId: register.gradeId,
        sectionId: register.sectionId,
        registerId: register.id,
        studentId: enrollment.studentId,
        enrollmentId: enrollment.enrollmentId,
        attendanceDate: register.attendanceDate,
        mode: 'DAILY',
        status: 'NOT_RECORDED',
      },
    });
    added += 1;
  }
  const counts = await tx.attendanceRecord.groupBy({
    by: ['status'],
    where: { organizationId: context.user.organizationId, registerId: register.id },
    _count: { _all: true },
  });
  const expectedCount = counts.reduce((sum, row) => sum + row._count._all, 0);
  const recordedCount = counts
    .filter((row) => row.status !== 'NOT_RECORDED')
    .reduce((sum, row) => sum + row._count._all, 0);
  await tx.attendanceRegister.update({
    where: { id: register.id },
    data: { expectedCount, recordedCount },
  });
  return added;
}

export async function openRegister(
  context: AuthContext,
  input: OpenRegisterInput,
): Promise<AttendanceRegisterView> {
  requirePermissionForService(context, 'attendance.record.create');
  await assertBranch(context, input.branchId);
  const year = await assertAcademicYear(context, input.academicYearId);
  const section = await assertSection(context, input.sectionId, {
    branchId: input.branchId,
    academicYearId: input.academicYearId,
  });
  if (section.status !== 'ACTIVE') throw conflict('The section is not active');
  if (input.mode === 'PERIOD') {
    throw badRequest(
      'Period-based attendance is not available because no timetable or period model exists in the accepted schema.',
      'period_attendance_unavailable',
    );
  }
  const attendanceDate = dateOnly(input.date);
  if (
    !isSameOrAfter(attendanceDate, year.startsOn) ||
    !isSameOrBefore(attendanceDate, year.endsOn)
  ) {
    throw badRequest('Attendance date must be inside the academic year');
  }
  const calendar = await withSqliteRetry(() =>
    getCalendarState(prisma, context.user.organizationId, input.branchId),
  );
  if (!calendar.configured) {
    throw badRequest('The branch school calendar is not configured', 'calendar_not_configured');
  }
  const working = isWorkingDate(calendar, attendanceDate, input.academicYearId);
  if (!working) {
    requirePermissionForService(context, 'attendance.exception.record');
    if (!input.exceptionReason || input.exceptionReason.trim().length < 3) {
      throw badRequest(
        'Attendance on a non-working day requires an authorized exception reason',
        'exception_reason_required',
      );
    }
  }
  try {
    const registerId = await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const existing = await tx.attendanceRegister.findFirst({
          where: {
            organizationId: context.user.organizationId,
            sectionId: input.sectionId,
            attendanceDate,
            mode: 'DAILY',
          },
        });
        if (existing) {
          if (existing.status !== 'FINALIZED') {
            await syncEligibleStudents(tx, context, existing);
          }
          return existing.id;
        }
        const created = await tx.attendanceRegister.create({
          data: {
            organizationId: context.user.organizationId,
            branchId: input.branchId,
            academicYearId: input.academicYearId,
            gradeId: section.gradeId,
            sectionId: input.sectionId,
            attendanceDate,
            mode: 'DAILY',
            status: 'OPEN',
            isException: !working,
            exceptionReason: !working ? input.exceptionReason?.trim() : null,
            createdBy: context.user.id,
            updatedBy: context.user.id,
          },
        });
        await syncEligibleStudents(tx, context, created);
        await tx.attendanceRegisterStatusHistory.create({
          data: {
            organizationId: context.user.organizationId,
            registerId: created.id,
            fromStatus: null,
            toStatus: 'OPEN',
            actorId: context.user.id,
            reason: !working ? input.exceptionReason?.trim() : null,
          },
        });
        await recordAttendanceAudit(tx, context, {
          branchId: input.branchId,
          action: SECURITY_AUDIT_ACTIONS.attendanceRegisterCreated,
          entityType: 'AttendanceRegister',
          entityId: created.id,
          details: {
            attendanceDate: dateKey(attendanceDate),
            sectionId: input.sectionId,
            isException: !working,
          },
        });
        if (!working) {
          await recordAttendanceAudit(tx, context, {
            branchId: input.branchId,
            action: SECURITY_AUDIT_ACTIONS.attendanceExceptionRecorded,
            entityType: 'AttendanceRegister',
            entityId: created.id,
            details: { reason: input.exceptionReason?.trim() },
          });
        }
        return created.id;
      }),
    );
    return getRegister(context, registerId);
  } catch (error) {
    handleWriteError(error, 'The attendance register could not be opened');
  }
}

export async function listRegisters(
  context: AuthContext,
  query: RegisterListQuery,
): Promise<Page<AttendanceRegisterView>> {
  requirePermissionForService(context, 'attendance.register.view');
  if (query.branchId) await assertBranch(context, query.branchId);
  const { page, pageSize, skip } = normalizePage(query);
  const where: Prisma.AttendanceRegisterWhereInput = {
    organizationId: context.user.organizationId,
    ...(context.allBranches ? {} : { branchId: { in: [...context.branchIds] } }),
    ...(query.branchId ? { branchId: query.branchId } : {}),
    ...(query.academicYearId ? { academicYearId: query.academicYearId } : {}),
    ...(query.gradeId ? { gradeId: query.gradeId } : {}),
    ...(query.sectionId ? { sectionId: query.sectionId } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.from || query.to
      ? {
          attendanceDate: {
            ...(query.from ? { gte: dateOnly(query.from) } : {}),
            ...(query.to ? { lte: dateOnly(query.to) } : {}),
          },
        }
      : {}),
  };
  const [items, total] = await Promise.all([
    withSqliteRetry(() =>
      prisma.attendanceRegister.findMany({
        where,
        include: registerInclude,
        orderBy: [{ attendanceDate: 'desc' }, { section: { code: 'asc' } }],
        skip,
        take: pageSize,
      }),
    ),
    withSqliteRetry(() => prisma.attendanceRegister.count({ where })),
  ]);
  return toPage(items.map(registerView), total, page, pageSize);
}

async function loadRecordForUpdate(context: AuthContext, registerId: string, recordId: string) {
  const record = await withSqliteRetry(() =>
    prisma.attendanceRecord.findFirst({
      where: {
        id: recordId,
        registerId,
        organizationId: context.user.organizationId,
      },
      include: {
        register: true,
        student: { include: { personProfile: true } },
      },
    }),
  );
  if (!record) throw notFound('Attendance record was not found');
  if (!context.allBranches && !context.branchIds.has(record.branchId)) {
    throw notFound('Attendance record was not found');
  }
  return record;
}

export async function updateAttendanceRecord(
  context: AuthContext,
  registerId: string,
  recordId: string,
  input: UpdateRecordInput,
): Promise<AttendanceRegisterView> {
  requirePermissionForService(context, 'attendance.record.update');
  const record = await loadRecordForUpdate(context, registerId, recordId);
  if (record.register.status === 'FINALIZED') {
    throw conflict('Finalized attendance cannot be changed without reopening the register');
  }
  if (record.register.status === 'REOPENED' && !input.reason) {
    throw badRequest('A correction reason is required for a reopened register');
  }
  const config = await withSqliteRetry(() =>
    getOrCreateConfig(prisma, context.user.organizationId, record.branchId),
  );
  let arrivalTime = input.arrivalTime ?? null;
  let earlyDepartureTime = input.earlyDepartureTime ?? null;
  if (input.status === 'LATE' && !arrivalTime) {
    throw badRequest('Arrival time is required for a late arrival');
  }
  if (input.status === 'EARLY_LEAVE' && !earlyDepartureTime) {
    throw badRequest('Early departure time is required for an early departure');
  }
  if (input.status === 'ABSENT' || input.status === 'EXCUSED') {
    arrivalTime = null;
    earlyDepartureTime = null;
  }
  if (input.status !== 'EARLY_LEAVE') earlyDepartureTime = null;
  const lateMinutes =
    input.status === 'LATE' && arrivalTime
      ? Math.max(0, timeToMinutes(arrivalTime) - parseTime(config.schoolStartTime))
      : null;
  const earlyLeaveMinutes =
    input.status === 'EARLY_LEAVE' && earlyDepartureTime
      ? Math.max(0, parseTime(config.schoolEndTime) - timeToMinutes(earlyDepartureTime))
      : null;
  try {
    await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const changed = await tx.attendanceRecord.updateMany({
          where: {
            id: record.id,
            organizationId: context.user.organizationId,
            ...(input.version ? { version: input.version } : {}),
          },
          data: {
            status: input.status,
            arrivalTime,
            earlyDepartureTime,
            lateMinutes,
            earlyLeaveMinutes,
            remarks: input.remarks ?? null,
            recordedBy: record.recordedBy ?? context.user.id,
            recordedAt: record.recordedAt ?? new Date(),
            updatedBy: context.user.id,
            version: { increment: 1 },
          },
        });
        if (changed.count !== 1) {
          throw conflict('The attendance record changed concurrently; retry the action');
        }
        await tx.attendanceRecordHistory.create({
          data: {
            organizationId: context.user.organizationId,
            recordId: record.id,
            changeType: record.register.status === 'REOPENED' ? 'CORRECTION' : 'UPDATE',
            fromStatus: record.status,
            toStatus: input.status,
            fromArrivalTime: record.arrivalTime,
            toArrivalTime: arrivalTime,
            fromEarlyDepartureTime: record.earlyDepartureTime,
            toEarlyDepartureTime: earlyDepartureTime,
            reason: input.reason ?? null,
            actorId: context.user.id,
          },
        });
        const counts = await tx.attendanceRecord.groupBy({
          by: ['status'],
          where: { organizationId: context.user.organizationId, registerId: record.registerId },
          _count: { _all: true },
        });
        const recordedCount = counts
          .filter((row) => row.status !== 'NOT_RECORDED')
          .reduce((sum, row) => sum + row._count._all, 0);
        await tx.attendanceRegister.update({
          where: { id: record.registerId },
          data: {
            recordedCount,
            status: record.register.status === 'OPEN' ? 'IN_PROGRESS' : record.register.status,
            updatedBy: context.user.id,
            version: { increment: 1 },
          },
        });
        await recordAttendanceAudit(tx, context, {
          branchId: record.branchId,
          action: SECURITY_AUDIT_ACTIONS.attendanceRecordUpdated,
          entityType: 'AttendanceRecord',
          entityId: record.id,
          details: {
            fromStatus: record.status,
            toStatus: input.status,
            reason: input.reason ?? null,
          },
        });
        if (
          input.status === 'ABSENT' ||
          input.status === 'LATE' ||
          input.status === 'EARLY_LEAVE'
        ) {
          await notifyAttendanceStatus(tx, {
            organizationId: context.user.organizationId,
            branchId: record.branchId,
            studentId: record.studentId,
            studentNameEn: record.student.personProfile.nameEn,
            studentNameAr: record.student.personProfile.nameAr,
            recordId: record.id,
            date: record.attendanceDate,
            status: input.status,
            notifyGuardians:
              input.status === 'ABSENT'
                ? config.notifyGuardiansOnAbsence
                : input.status === 'LATE'
                  ? config.notifyGuardiansOnLate
                  : config.notifyGuardiansOnEarlyLeave,
          });
        }
      }),
    );
    return getRegister(context, registerId);
  } catch (error) {
    handleWriteError(error, 'The attendance record could not be updated');
  }
}

export async function bulkMarkPresent(
  context: AuthContext,
  registerId: string,
  input: BulkMarkInput,
): Promise<{ updated: number; register: AttendanceRegisterView }> {
  requirePermissionForService(context, 'attendance.record.bulk');
  const register = await loadRegister(context, registerId);
  if (register.status === 'FINALIZED') {
    throw conflict('Finalized attendance cannot be bulk modified');
  }
  try {
    const updated = await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const records = await tx.attendanceRecord.findMany({
          where: {
            organizationId: context.user.organizationId,
            registerId,
            status: 'NOT_RECORDED',
            ...(input.recordIds ? { id: { in: input.recordIds } } : {}),
          },
          select: { id: true, status: true },
        });
        if (records.length === 0) return 0;
        const changed = await tx.attendanceRecord.updateMany({
          where: {
            organizationId: context.user.organizationId,
            registerId,
            status: 'NOT_RECORDED',
            id: { in: records.map((record) => record.id) },
          },
          data: {
            status: 'PRESENT',
            recordedBy: context.user.id,
            recordedAt: new Date(),
            updatedBy: context.user.id,
            version: { increment: 1 },
          },
        });
        if (changed.count !== records.length) {
          throw conflict('The attendance register changed concurrently; retry the bulk action');
        }
        for (const record of records) {
          await tx.attendanceRecordHistory.create({
            data: {
              organizationId: context.user.organizationId,
              recordId: record.id,
              changeType: 'BULK_MARK',
              fromStatus: 'NOT_RECORDED',
              toStatus: 'PRESENT',
              actorId: context.user.id,
            },
          });
        }
        const counts = await tx.attendanceRecord.groupBy({
          by: ['status'],
          where: { organizationId: context.user.organizationId, registerId },
          _count: { _all: true },
        });
        const recordedCount = counts
          .filter((row) => row.status !== 'NOT_RECORDED')
          .reduce((sum, row) => sum + row._count._all, 0);
        await tx.attendanceRegister.update({
          where: { id: registerId },
          data: {
            recordedCount,
            status: register.status === 'OPEN' ? 'IN_PROGRESS' : register.status,
            updatedBy: context.user.id,
            version: { increment: 1 },
          },
        });
        await recordAttendanceAudit(tx, context, {
          branchId: register.branchId,
          action: SECURITY_AUDIT_ACTIONS.attendanceRecordsBulkMarked,
          entityType: 'AttendanceRegister',
          entityId: registerId,
          details: { updated: changed.count },
        });
        return changed.count;
      }),
    );
    return { updated, register: await getRegister(context, registerId) };
  } catch (error) {
    handleWriteError(error, 'The bulk attendance action could not be completed');
  }
}

async function registerTransition(
  context: AuthContext,
  registerId: string,
  input: RegisterActionInput,
  action: 'SUBMIT' | 'FINALIZE' | 'REOPEN',
): Promise<AttendanceRegisterView> {
  const register = await loadRegister(context, registerId);
  const permission =
    action === 'SUBMIT'
      ? 'attendance.register.submit'
      : action === 'FINALIZE'
        ? 'attendance.register.finalize'
        : 'attendance.register.reopen';
  requirePermissionForService(context, permission);
  const config = await withSqliteRetry(() =>
    getOrCreateConfig(prisma, context.user.organizationId, register.branchId),
  );
  if (action === 'FINALIZE') {
    const missing = register.records.filter((record) => record.status === 'NOT_RECORDED').length;
    if (config.requireCompleteRegister && missing > 0) {
      throw conflict(
        `Attendance register cannot be finalized while ${missing} student record(s) are not recorded`,
        'register_incomplete',
      );
    }
    if (register.status !== 'SUBMITTED') {
      throw conflict('Only a submitted register can be finalized');
    }
  }
  if (action === 'SUBMIT' && !['OPEN', 'IN_PROGRESS', 'REOPENED'].includes(register.status)) {
    throw conflict('The register cannot be submitted from its current status');
  }
  if (action === 'REOPEN') {
    if (register.status !== 'FINALIZED')
      throw conflict('Only a finalized register can be reopened');
    if (!config.allowReopen) throw conflict('Register reopening is disabled for this branch');
    if (!input.reason || input.reason.trim().length < 3) {
      throw badRequest('A reopening reason is required');
    }
  }
  try {
    await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const now = new Date();
        const changed = await tx.attendanceRegister.updateMany({
          where: {
            id: register.id,
            organizationId: context.user.organizationId,
            status: register.status,
            version: register.version,
          },
          data:
            action === 'SUBMIT'
              ? {
                  status: 'SUBMITTED',
                  submittedBy: context.user.id,
                  submittedAt: now,
                  updatedBy: context.user.id,
                  version: { increment: 1 },
                }
              : action === 'FINALIZE'
                ? {
                    status: 'FINALIZED',
                    finalizedBy: context.user.id,
                    finalizedAt: now,
                    updatedBy: context.user.id,
                    version: { increment: 1 },
                  }
                : {
                    status: 'REOPENED',
                    reopenedBy: context.user.id,
                    reopenedAt: now,
                    reopenReason: input.reason?.trim(),
                    updatedBy: context.user.id,
                    version: { increment: 1 },
                  },
        });
        if (changed.count !== 1) {
          throw conflict('The attendance register changed concurrently; retry the action');
        }
        await tx.attendanceRegisterStatusHistory.create({
          data: {
            organizationId: context.user.organizationId,
            registerId: register.id,
            fromStatus: register.status,
            toStatus:
              action === 'SUBMIT' ? 'SUBMITTED' : action === 'FINALIZE' ? 'FINALIZED' : 'REOPENED',
            reason: input.reason?.trim() ?? null,
            actorId: context.user.id,
          },
        });
        await recordAttendanceAudit(tx, context, {
          branchId: register.branchId,
          action:
            action === 'SUBMIT'
              ? SECURITY_AUDIT_ACTIONS.attendanceRegisterSubmitted
              : action === 'FINALIZE'
                ? SECURITY_AUDIT_ACTIONS.attendanceRegisterFinalized
                : SECURITY_AUDIT_ACTIONS.attendanceRegisterReopened,
          entityType: 'AttendanceRegister',
          entityId: register.id,
          details: input.reason ? { reason: input.reason } : undefined,
        });
      }),
    );
    return getRegister(context, registerId);
  } catch (error) {
    handleWriteError(error, 'The attendance register action could not be completed');
  }
}

export async function submitRegister(
  context: AuthContext,
  registerId: string,
  input: RegisterActionInput,
): Promise<AttendanceRegisterView> {
  return registerTransition(context, registerId, input, 'SUBMIT');
}

export async function finalizeRegister(
  context: AuthContext,
  registerId: string,
  input: RegisterActionInput,
): Promise<AttendanceRegisterView> {
  return registerTransition(context, registerId, input, 'FINALIZE');
}

export async function reopenRegister(
  context: AuthContext,
  registerId: string,
  input: RegisterActionInput,
): Promise<AttendanceRegisterView> {
  return registerTransition(context, registerId, input, 'REOPEN');
}

export function statusIsRecorded(status: string): boolean {
  return status !== 'NOT_RECORDED' && (ATTENDANCE_STATUSES as readonly string[]).includes(status);
}
