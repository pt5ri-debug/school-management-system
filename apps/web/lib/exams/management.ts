import 'server-only';
import { prisma } from '../db';
import { recordAuditEvent } from '../audit';
import { withSqliteRetry } from '../sqlite-retry';
import { SECURITY_AUDIT_ACTIONS } from '../security/constants';
import { hasAnyPermission } from '../security/authorization';
import type { AuthContext } from '../security/session';
import type {
  assignExamTeacherSchema,
  createAssessmentCategorySchema,
  createExamPeriodSchema,
  examScheduleSchema,
  updateAssessmentCategorySchema,
  updateExamPeriodSchema,
} from './schemas';
import type { z } from 'zod';
import {
  assertExamBranch,
  badRequest,
  conflict,
  handleWriteError,
  notFound,
  requireAllBranches,
  requirePermission,
} from './shared';

type CreateCategoryInput = z.infer<typeof createAssessmentCategorySchema>;
type UpdateCategoryInput = z.infer<typeof updateAssessmentCategorySchema>;
type CreatePeriodInput = z.infer<typeof createExamPeriodSchema>;
type UpdatePeriodInput = z.infer<typeof updateExamPeriodSchema>;
type ExamScheduleInput = z.infer<typeof examScheduleSchema>;
type AssignTeacherInput = z.infer<typeof assignExamTeacherSchema>;

export interface AssessmentCategoryView {
  id: string;
  code: string;
  nameEn: string;
  nameAr: string;
  isActive: boolean;
  displayOrder: number;
}

export interface ExamPeriodView {
  id: string;
  branchId: string;
  academicYearId: string;
  termId: string | null;
  code: string;
  nameEn: string;
  nameAr: string;
  startsOn: Date;
  endsOn: Date;
  status: string;
  version: number;
  examCount: number;
  publishedAt: Date | null;
  cancelReason: string | null;
}

export interface ExamScheduleView {
  examId: string;
  code: string;
  nameEn: string;
  nameAr: string;
  assessmentType: string;
  branchId: string;
  sectionId: string;
  sectionNameEn: string;
  sectionNameAr: string;
  gradeNameEn: string;
  gradeNameAr: string;
  termId: string | null;
  periodId: string | null;
  categoryId: string | null;
  examDate: Date;
  startTime: string | null;
  durationMinutes: number | null;
  roomId: string | null;
  roomNameEn: string | null;
  roomNameAr: string | null;
  status: string;
  isCancelled: boolean;
  cancelReason: string | null;
  version: number;
}

function timeToMinutes(value: string): number {
  const [hours, minutes] = value.split(':').map(Number);
  return (hours ?? 0) * 60 + (minutes ?? 0);
}

function overlaps(
  aStart: string | null,
  aDuration: number | null,
  bStart: string | null,
  bDuration: number | null,
): boolean {
  if (!aStart || !aDuration || !bStart || !bDuration) return false;
  const aFrom = timeToMinutes(aStart);
  const bFrom = timeToMinutes(bStart);
  return aFrom < bFrom + bDuration && bFrom < aFrom + aDuration;
}

function categoryView(category: {
  id: string;
  code: string;
  nameEn: string;
  nameAr: string;
  isActive: boolean;
  displayOrder: number;
}): AssessmentCategoryView {
  return {
    id: category.id,
    code: category.code,
    nameEn: category.nameEn,
    nameAr: category.nameAr,
    isActive: category.isActive,
    displayOrder: category.displayOrder,
  };
}

export async function listAssessmentCategories(
  context: AuthContext,
): Promise<AssessmentCategoryView[]> {
  requirePermission(context, 'exam.view');
  const categories = await withSqliteRetry(() =>
    prisma.assessmentCategory.findMany({
      where: { organizationId: context.user.organizationId },
      orderBy: [{ displayOrder: 'asc' }, { code: 'asc' }],
    }),
  );
  return categories.map(categoryView);
}

export async function createAssessmentCategory(
  context: AuthContext,
  input: CreateCategoryInput,
): Promise<AssessmentCategoryView> {
  requirePermission(context, 'exam.category.manage');
  requireAllBranches(context);
  try {
    const category = await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const created = await tx.assessmentCategory.create({
          data: {
            organizationId: context.user.organizationId,
            code: input.code,
            nameEn: input.nameEn,
            nameAr: input.nameAr,
            displayOrder: input.displayOrder ?? 0,
            createdBy: context.user.id,
          },
        });
        await recordAuditEvent(tx, {
          organizationId: context.user.organizationId,
          actorType: 'user',
          actorId: context.user.id,
          action: SECURITY_AUDIT_ACTIONS.assessmentCategoryCreated,
          entityType: 'AssessmentCategory',
          entityId: created.id,
          details: { code: created.code },
        });
        return created;
      }),
    );
    return categoryView(category);
  } catch (error) {
    handleWriteError(error, 'The assessment category could not be created');
  }
}

export async function updateAssessmentCategory(
  context: AuthContext,
  categoryId: string,
  input: UpdateCategoryInput,
): Promise<AssessmentCategoryView> {
  requirePermission(context, 'exam.category.manage');
  requireAllBranches(context);
  const existing = await withSqliteRetry(() =>
    prisma.assessmentCategory.findFirst({
      where: { id: categoryId, organizationId: context.user.organizationId },
    }),
  );
  if (!existing) throw notFound('Assessment category was not found');
  try {
    const category = await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const updated = await tx.assessmentCategory.update({
          where: { id: categoryId },
          data: { ...input, updatedBy: context.user.id },
        });
        await recordAuditEvent(tx, {
          organizationId: context.user.organizationId,
          actorType: 'user',
          actorId: context.user.id,
          action: SECURITY_AUDIT_ACTIONS.assessmentCategoryUpdated,
          entityType: 'AssessmentCategory',
          entityId: categoryId,
        });
        return updated;
      }),
    );
    return categoryView(category);
  } catch (error) {
    handleWriteError(error, 'The assessment category could not be updated');
  }
}

export async function listExamPeriods(
  context: AuthContext,
  query: { branchId?: string; academicYearId?: string; termId?: string } = {},
): Promise<ExamPeriodView[]> {
  requirePermission(context, 'exam.view');
  const periods = await withSqliteRetry(() =>
    prisma.examPeriod.findMany({
      where: {
        organizationId: context.user.organizationId,
        ...(context.allBranches ? {} : { branchId: { in: [...context.branchIds] } }),
        ...(query.branchId ? { branchId: query.branchId } : {}),
        ...(query.academicYearId ? { academicYearId: query.academicYearId } : {}),
        ...(query.termId ? { termId: query.termId } : {}),
      },
      orderBy: [{ startsOn: 'desc' }, { code: 'asc' }],
    }),
  );
  const counts = periods.length
    ? await withSqliteRetry(() =>
        prisma.exam.groupBy({
          by: ['periodId'],
          where: {
            organizationId: context.user.organizationId,
            periodId: { in: periods.map((period) => period.id) },
          },
          _count: { _all: true },
        }),
      )
    : [];
  const countByPeriod = new Map(counts.map((entry) => [entry.periodId, entry._count._all]));
  return periods.map((period) => ({
    id: period.id,
    branchId: period.branchId,
    academicYearId: period.academicYearId,
    termId: period.termId,
    code: period.code,
    nameEn: period.nameEn,
    nameAr: period.nameAr,
    startsOn: period.startsOn,
    endsOn: period.endsOn,
    status: period.status,
    version: period.version,
    examCount: countByPeriod.get(period.id) ?? 0,
    publishedAt: period.publishedAt,
    cancelReason: period.cancelReason,
  }));
}

export async function createExamPeriod(
  context: AuthContext,
  input: CreatePeriodInput,
): Promise<ExamPeriodView> {
  requirePermission(context, 'exam.period.manage');
  await assertExamBranch(context, input.branchId);
  const year = await withSqliteRetry(() =>
    prisma.academicYear.findFirst({
      where: { id: input.academicYearId, organizationId: context.user.organizationId },
    }),
  );
  if (!year) throw notFound('Academic year was not found');
  const periodTermId = input.termId;
  if (periodTermId) {
    const term = await withSqliteRetry(() =>
      prisma.academicTerm.findFirst({
        where: {
          id: periodTermId,
          organizationId: context.user.organizationId,
          academicYearId: input.academicYearId,
        },
      }),
    );
    if (!term) throw conflict('The academic term does not belong to the academic year');
  }
  try {
    const period = await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const created = await tx.examPeriod.create({
          data: {
            organizationId: context.user.organizationId,
            branchId: input.branchId,
            academicYearId: input.academicYearId,
            termId: input.termId ?? null,
            code: input.code,
            nameEn: input.nameEn,
            nameAr: input.nameAr,
            startsOn: input.startsOn,
            endsOn: input.endsOn,
            createdBy: context.user.id,
          },
        });
        await recordAuditEvent(tx, {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          actorType: 'user',
          actorId: context.user.id,
          action: SECURITY_AUDIT_ACTIONS.examPeriodCreated,
          entityType: 'ExamPeriod',
          entityId: created.id,
          details: { code: created.code },
        });
        return created;
      }),
    );
    return {
      id: period.id,
      branchId: period.branchId,
      academicYearId: period.academicYearId,
      termId: period.termId,
      code: period.code,
      nameEn: period.nameEn,
      nameAr: period.nameAr,
      startsOn: period.startsOn,
      endsOn: period.endsOn,
      status: period.status,
      version: period.version,
      examCount: 0,
      publishedAt: period.publishedAt,
      cancelReason: period.cancelReason,
    };
  } catch (error) {
    handleWriteError(error, 'The examination period could not be created');
  }
}

export async function updateExamPeriod(
  context: AuthContext,
  periodId: string,
  input: UpdatePeriodInput,
): Promise<ExamPeriodView> {
  requirePermission(context, 'exam.period.manage');
  const existing = await withSqliteRetry(() =>
    prisma.examPeriod.findFirst({
      where: { id: periodId, organizationId: context.user.organizationId },
    }),
  );
  if (!existing) throw notFound('Examination period was not found');
  await assertExamBranch(context, existing.branchId);
  if (existing.status !== 'DRAFT') throw conflict('Only draft periods can be edited');
  const startsOn = input.startsOn ?? existing.startsOn;
  const endsOn = input.endsOn ?? existing.endsOn;
  if (startsOn > endsOn) throw badRequest('Period end date must be on or after the start date');
  try {
    const period = await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const updated = await tx.examPeriod.update({
          where: { id: periodId },
          data: { ...input, updatedBy: context.user.id, version: { increment: 1 } },
        });
        await recordAuditEvent(tx, {
          organizationId: context.user.organizationId,
          branchId: existing.branchId,
          actorType: 'user',
          actorId: context.user.id,
          action: SECURITY_AUDIT_ACTIONS.examPeriodUpdated,
          entityType: 'ExamPeriod',
          entityId: periodId,
        });
        return updated;
      }),
    );
    return {
      id: period.id,
      branchId: period.branchId,
      academicYearId: period.academicYearId,
      termId: period.termId,
      code: period.code,
      nameEn: period.nameEn,
      nameAr: period.nameAr,
      startsOn: period.startsOn,
      endsOn: period.endsOn,
      status: period.status,
      version: period.version,
      examCount: 0,
      publishedAt: period.publishedAt,
      cancelReason: period.cancelReason,
    };
  } catch (error) {
    handleWriteError(error, 'The examination period could not be updated');
  }
}

export async function publishExamPeriod(context: AuthContext, periodId: string): Promise<void> {
  requirePermission(context, 'exam.schedule.publish');
  const period = await withSqliteRetry(() =>
    prisma.examPeriod.findFirst({
      where: { id: periodId, organizationId: context.user.organizationId },
    }),
  );
  if (!period) throw notFound('Examination period was not found');
  await assertExamBranch(context, period.branchId);
  if (period.status !== 'DRAFT') throw conflict('Only a draft period can be published');
  await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const updated = await tx.examPeriod.updateMany({
        where: { id: periodId, status: 'DRAFT' },
        data: {
          status: 'PUBLISHED',
          publishedBy: context.user.id,
          publishedAt: new Date(),
          version: { increment: 1 },
        },
      });
      if (updated.count !== 1) throw conflict('Only a draft period can be published');
      await recordAuditEvent(tx, {
        organizationId: context.user.organizationId,
        branchId: period.branchId,
        actorType: 'user',
        actorId: context.user.id,
        action: SECURITY_AUDIT_ACTIONS.examPeriodPublished,
        entityType: 'ExamPeriod',
        entityId: periodId,
      });
    }),
  );
}

export async function cancelExamPeriod(
  context: AuthContext,
  periodId: string,
  reason: string,
): Promise<void> {
  requirePermission(context, 'exam.schedule.publish');
  const period = await withSqliteRetry(() =>
    prisma.examPeriod.findFirst({
      where: { id: periodId, organizationId: context.user.organizationId },
    }),
  );
  if (!period) throw notFound('Examination period was not found');
  await assertExamBranch(context, period.branchId);
  if (period.status === 'CANCELLED') throw conflict('The period is already cancelled');
  await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      await tx.examPeriod.update({
        where: { id: periodId },
        data: {
          status: 'CANCELLED',
          cancelledBy: context.user.id,
          cancelledAt: new Date(),
          cancelReason: reason,
          version: { increment: 1 },
        },
      });
      await recordAuditEvent(tx, {
        organizationId: context.user.organizationId,
        branchId: period.branchId,
        actorType: 'user',
        actorId: context.user.id,
        action: SECURITY_AUDIT_ACTIONS.examPeriodCancelled,
        entityType: 'ExamPeriod',
        entityId: periodId,
        details: { reason },
      });
    }),
  );
}

async function assertNoScheduleConflicts(
  context: AuthContext,
  exam: {
    id: string;
    sectionId: string;
    examDate: Date;
    roomId: string | null;
  },
  startTime: string | null,
  durationMinutes: number | null,
): Promise<void> {
  if (!startTime || !durationMinutes) return;
  const sameDay = await withSqliteRetry(() =>
    prisma.exam.findMany({
      where: {
        organizationId: context.user.organizationId,
        examDate: exam.examDate,
        isCancelled: false,
        id: { not: exam.id },
      },
      select: {
        id: true,
        sectionId: true,
        roomId: true,
        startTime: true,
        durationMinutes: true,
        code: true,
      },
    }),
  );
  for (const other of sameDay) {
    if (!overlaps(startTime, durationMinutes, other.startTime, other.durationMinutes)) continue;
    if (exam.roomId && other.roomId === exam.roomId) {
      throw conflict(`Room conflict with examination ${other.code}`);
    }
    if (other.sectionId === exam.sectionId) {
      throw conflict(`The section already has an overlapping examination ${other.code}`);
    }
  }
}

export async function updateExamSchedule(
  context: AuthContext,
  examId: string,
  input: ExamScheduleInput,
): Promise<ExamScheduleView> {
  requirePermission(context, 'exam.schedule.manage');
  const exam = await withSqliteRetry(() =>
    prisma.exam.findFirst({
      where: { id: examId, organizationId: context.user.organizationId },
      include: { section: { include: { grade: true } } },
    }),
  );
  if (!exam) throw notFound('Examination was not found');
  await assertExamBranch(context, exam.branchId);
  if (exam.status !== 'DRAFT') throw conflict('Only draft examinations can be rescheduled');
  if (exam.isCancelled) throw conflict('A cancelled examination cannot be rescheduled');
  if (input.version !== undefined && input.version !== exam.version) {
    throw conflict('The examination was changed by another user; reload and try again');
  }
  const roomId = input.roomId;
  if (roomId) {
    const room = await withSqliteRetry(() =>
      prisma.classroom.findFirst({
        where: {
          id: roomId,
          organizationId: context.user.organizationId,
          branchId: exam.branchId,
          isActive: true,
        },
      }),
    );
    if (!room) throw notFound('Examination room was not found in this branch');
  }
  const schedulePeriodId = input.periodId;
  if (schedulePeriodId) {
    const period = await withSqliteRetry(() =>
      prisma.examPeriod.findFirst({
        where: {
          id: schedulePeriodId,
          organizationId: context.user.organizationId,
          branchId: exam.branchId,
          academicYearId: exam.academicYearId,
          ...(exam.termId ? { termId: exam.termId } : {}),
        },
      }),
    );
    if (!period) throw notFound('Examination period was not found for this branch and year');
    if (period.status === 'CANCELLED') throw conflict('The examination period is cancelled');
    if (exam.examDate < period.startsOn || exam.examDate > period.endsOn) {
      throw conflict('The examination date is outside the selected period');
    }
  }
  const assessmentCategoryId = input.assessmentCategoryId;
  if (assessmentCategoryId) {
    const category = await withSqliteRetry(() =>
      prisma.assessmentCategory.findFirst({
        where: {
          id: assessmentCategoryId,
          organizationId: context.user.organizationId,
          isActive: true,
        },
      }),
    );
    if (!category) throw notFound('Assessment category was not found');
  }
  const examTermId = exam.termId;
  if (examTermId) {
    const term = await withSqliteRetry(() =>
      prisma.academicTerm.findFirst({
        where: { id: examTermId, organizationId: context.user.organizationId },
      }),
    );
    if (!term) throw notFound('Academic term was not found');
    if (exam.examDate < term.startsOn || exam.examDate > term.endsOn) {
      if (!input.termExceptionReason) {
        throw conflict(
          'The examination date is outside the academic term; an exception reason is required',
        );
      }
      requirePermission(context, 'exam.schedule.exception');
    }
  }
  const startTime = input.startTime === undefined ? exam.startTime : input.startTime;
  const durationMinutes =
    input.durationMinutes === undefined ? exam.durationMinutes : input.durationMinutes;
  if ((startTime && !durationMinutes) || (!startTime && durationMinutes)) {
    throw badRequest('Start time and duration must be set together');
  }
  await assertNoScheduleConflicts(
    context,
    {
      id: exam.id,
      sectionId: exam.sectionId,
      examDate: exam.examDate,
      roomId: input.roomId ?? exam.roomId,
    },
    startTime,
    durationMinutes,
  );
  try {
    await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        await tx.exam.update({
          where: { id: examId },
          data: {
            ...(input.periodId !== undefined ? { periodId: input.periodId } : {}),
            ...(input.assessmentCategoryId !== undefined
              ? { assessmentCategoryId: input.assessmentCategoryId }
              : {}),
            ...(input.startTime !== undefined ? { startTime: input.startTime } : {}),
            ...(input.durationMinutes !== undefined
              ? { durationMinutes: input.durationMinutes }
              : {}),
            ...(input.roomId !== undefined ? { roomId: input.roomId } : {}),
            ...(input.termExceptionReason !== undefined
              ? { termExceptionReason: input.termExceptionReason }
              : {}),
            updatedBy: context.user.id,
            version: { increment: 1 },
          },
        });
        await recordAuditEvent(tx, {
          organizationId: context.user.organizationId,
          branchId: exam.branchId,
          actorType: 'user',
          actorId: context.user.id,
          action: SECURITY_AUDIT_ACTIONS.examScheduleUpdated,
          entityType: 'Exam',
          entityId: examId,
          details: { startTime, durationMinutes, roomId: input.roomId ?? exam.roomId },
        });
      }),
    );
    return getExamSchedule(context, examId);
  } catch (error) {
    handleWriteError(error, 'The examination schedule could not be updated');
  }
}

export async function cancelExamSchedule(
  context: AuthContext,
  examId: string,
  reason: string,
): Promise<void> {
  requirePermission(context, 'exam.schedule.publish');
  const exam = await withSqliteRetry(() =>
    prisma.exam.findFirst({
      where: { id: examId, organizationId: context.user.organizationId },
    }),
  );
  if (!exam) throw notFound('Examination was not found');
  await assertExamBranch(context, exam.branchId);
  if (exam.isCancelled) throw conflict('The examination is already cancelled');
  await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      await tx.exam.update({
        where: { id: examId },
        data: {
          isCancelled: true,
          cancelledBy: context.user.id,
          cancelledAt: new Date(),
          cancelReason: reason,
          version: { increment: 1 },
        },
      });
      await recordAuditEvent(tx, {
        organizationId: context.user.organizationId,
        branchId: exam.branchId,
        actorType: 'user',
        actorId: context.user.id,
        action: SECURITY_AUDIT_ACTIONS.examScheduleCancelled,
        entityType: 'Exam',
        entityId: examId,
        details: { reason },
      });
    }),
  );
}

export async function getExamSchedule(
  context: AuthContext,
  examId: string,
): Promise<ExamScheduleView> {
  requirePermission(context, 'exam.view');
  const exam = await withSqliteRetry(() =>
    prisma.exam.findFirst({
      where: { id: examId, organizationId: context.user.organizationId },
      include: { section: { include: { grade: true } } },
    }),
  );
  if (!exam) throw notFound('Examination was not found');
  await assertExamBranch(context, exam.branchId);
  let room: { nameEn: string; nameAr: string } | null = null;
  const examRoomId = exam.roomId;
  if (examRoomId) {
    room = await withSqliteRetry(() =>
      prisma.classroom.findFirst({
        where: {
          id: examRoomId,
          organizationId: context.user.organizationId,
          branchId: exam.branchId,
        },
        select: { nameEn: true, nameAr: true },
      }),
    );
  }
  return {
    examId: exam.id,
    code: exam.code,
    nameEn: exam.nameEn,
    nameAr: exam.nameAr,
    assessmentType: exam.assessmentType,
    branchId: exam.branchId,
    sectionId: exam.sectionId,
    sectionNameEn: exam.section.nameEn,
    sectionNameAr: exam.section.nameAr,
    gradeNameEn: exam.section.grade.nameEn,
    gradeNameAr: exam.section.grade.nameAr,
    termId: exam.termId,
    periodId: exam.periodId,
    categoryId: exam.assessmentCategoryId,
    examDate: exam.examDate,
    startTime: exam.startTime,
    durationMinutes: exam.durationMinutes,
    roomId: exam.roomId,
    roomNameEn: room?.nameEn ?? null,
    roomNameAr: room?.nameAr ?? null,
    status: exam.status,
    isCancelled: exam.isCancelled,
    cancelReason: exam.cancelReason,
    version: exam.version,
  };
}

export async function listExamSchedules(
  context: AuthContext,
  query: {
    branchId?: string;
    academicYearId?: string;
    termId?: string;
    periodId?: string;
    sectionId?: string;
    from?: Date;
    to?: Date;
    includeCancelled?: boolean;
  } = {},
): Promise<ExamScheduleView[]> {
  requirePermission(context, 'exam.view');
  const exams = await withSqliteRetry(() =>
    prisma.exam.findMany({
      where: {
        organizationId: context.user.organizationId,
        ...(context.allBranches ? {} : { branchId: { in: [...context.branchIds] } }),
        ...(query.branchId ? { branchId: query.branchId } : {}),
        ...(query.academicYearId ? { academicYearId: query.academicYearId } : {}),
        ...(query.termId ? { termId: query.termId } : {}),
        ...(query.periodId ? { periodId: query.periodId } : {}),
        ...(query.sectionId ? { sectionId: query.sectionId } : {}),
        ...(query.includeCancelled ? {} : { isCancelled: false }),
        ...(query.from || query.to
          ? {
              examDate: {
                ...(query.from ? { gte: query.from } : {}),
                ...(query.to ? { lte: query.to } : {}),
              },
            }
          : {}),
      },
      include: { section: { include: { grade: true } } },
      orderBy: [{ examDate: 'asc' }, { startTime: 'asc' }],
    }),
  );
  const roomIds = [...new Set(exams.map((exam) => exam.roomId).filter(Boolean))] as string[];
  const rooms = roomIds.length
    ? await withSqliteRetry(() =>
        prisma.classroom.findMany({
          where: { organizationId: context.user.organizationId, id: { in: roomIds } },
          select: { id: true, nameEn: true, nameAr: true },
        }),
      )
    : [];
  const roomById = new Map(rooms.map((room) => [room.id, room]));
  return exams.map((exam) => {
    const room = exam.roomId ? roomById.get(exam.roomId) : undefined;
    return {
      examId: exam.id,
      code: exam.code,
      nameEn: exam.nameEn,
      nameAr: exam.nameAr,
      assessmentType: exam.assessmentType,
      branchId: exam.branchId,
      sectionId: exam.sectionId,
      sectionNameEn: exam.section.nameEn,
      sectionNameAr: exam.section.nameAr,
      gradeNameEn: exam.section.grade.nameEn,
      gradeNameAr: exam.section.grade.nameAr,
      termId: exam.termId,
      periodId: exam.periodId,
      categoryId: exam.assessmentCategoryId,
      examDate: exam.examDate,
      startTime: exam.startTime,
      durationMinutes: exam.durationMinutes,
      roomId: exam.roomId,
      roomNameEn: room?.nameEn ?? null,
      roomNameAr: room?.nameAr ?? null,
      status: exam.status,
      isCancelled: exam.isCancelled,
      cancelReason: exam.cancelReason,
      version: exam.version,
    };
  });
}

export async function assignExamTeacher(
  context: AuthContext,
  examSubjectId: string,
  input: AssignTeacherInput,
): Promise<void> {
  requirePermission(context, 'exam.assignment.manage');
  const subject = await withSqliteRetry(() =>
    prisma.examSubject.findFirst({
      where: { id: examSubjectId, organizationId: context.user.organizationId },
      include: { exam: true },
    }),
  );
  if (!subject) throw notFound('Exam subject was not found');
  await assertExamBranch(context, subject.exam.branchId);
  const user = await withSqliteRetry(() =>
    prisma.user.findFirst({
      where: { id: input.userId, organizationId: context.user.organizationId, isActive: true },
    }),
  );
  if (!user) throw notFound('User was not found');
  try {
    await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        await tx.examSubjectTeacher.upsert({
          where: {
            organizationId_examSubjectId_userId: {
              organizationId: context.user.organizationId,
              examSubjectId,
              userId: input.userId,
            },
          },
          create: {
            organizationId: context.user.organizationId,
            examSubjectId,
            userId: input.userId,
            assignedBy: context.user.id,
          },
          update: {},
        });
        await recordAuditEvent(tx, {
          organizationId: context.user.organizationId,
          branchId: subject.exam.branchId,
          actorType: 'user',
          actorId: context.user.id,
          action: SECURITY_AUDIT_ACTIONS.examTeacherAssigned,
          entityType: 'ExamSubject',
          entityId: examSubjectId,
          details: { userId: input.userId },
        });
      }),
    );
  } catch (error) {
    handleWriteError(error, 'The examination teacher could not be assigned');
  }
}

export async function removeExamTeacher(
  context: AuthContext,
  examSubjectId: string,
  userId: string,
): Promise<void> {
  requirePermission(context, 'exam.assignment.manage');
  const subject = await withSqliteRetry(() =>
    prisma.examSubject.findFirst({
      where: { id: examSubjectId, organizationId: context.user.organizationId },
      include: { exam: true },
    }),
  );
  if (!subject) throw notFound('Exam subject was not found');
  await assertExamBranch(context, subject.exam.branchId);
  await withSqliteRetry(() =>
    prisma.examSubjectTeacher.deleteMany({
      where: {
        organizationId: context.user.organizationId,
        examSubjectId,
        userId,
      },
    }),
  );
}

export async function isAssignedTeacher(
  context: AuthContext,
  examSubjectId: string,
): Promise<boolean> {
  if (hasAnyPermission(context, ['exam.manage', 'exam.correction', 'exam.result.approve'])) {
    return true;
  }
  const assignments = await withSqliteRetry(() =>
    prisma.examSubjectTeacher.count({
      where: { organizationId: context.user.organizationId, examSubjectId },
    }),
  );
  if (assignments === 0) return true;
  const own = await withSqliteRetry(() =>
    prisma.examSubjectTeacher.count({
      where: {
        organizationId: context.user.organizationId,
        examSubjectId,
        userId: context.user.id,
      },
    }),
  );
  return own > 0;
}
