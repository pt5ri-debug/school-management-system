import 'server-only';
import { prisma } from '../db';
import { recordAuditEvent } from '../audit';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import { SECURITY_AUDIT_ACTIONS } from '../security/constants';
import type { AuthContext } from '../security/session';
import type {
  makeupDecisionSchema,
  makeupRequestSchema,
  markRegisterActionSchema,
} from './schemas';
import type { z } from 'zod';
import {
  assertExamBranch,
  conflict,
  forbidden,
  handleWriteError,
  notFound,
  requirePermission,
} from './shared';

type MarkRegisterAction = z.infer<typeof markRegisterActionSchema>;
type MakeupRequest = z.infer<typeof makeupRequestSchema>;
type MakeupDecision = z.infer<typeof makeupDecisionSchema>;

export interface MarkRegisterView {
  id: string;
  examId: string;
  examSubjectId: string;
  branchId: string;
  status: string;
  version: number;
  expectedCount: number;
  enteredCount: number;
  submittedBy: string | null;
  submittedAt: Date | null;
  reviewedBy: string | null;
  reviewedAt: Date | null;
  approvedBy: string | null;
  approvedAt: Date | null;
  returnedBy: string | null;
  returnedAt: Date | null;
  reviewReason: string | null;
  lockedBy: string | null;
  lockedAt: Date | null;
  examCode: string;
  examNameEn: string;
  examNameAr: string;
  subjectCode: string;
  subjectNameEn: string;
  subjectNameAr: string;
  sectionNameEn: string;
  sectionNameAr: string;
  examDate: Date;
}

export interface MarkRegisterMarkView {
  id: string;
  studentId: string;
  enrollmentId: string;
  studentNumber: string;
  nameEn: string;
  nameAr: string;
  scoreCenti: number | null;
  examStatus: string;
  excuseId: string | null;
  remarks: string | null;
  version: number;
}

export interface MarkRegisterDetailView extends MarkRegisterView {
  marks: MarkRegisterMarkView[];
}

export interface MakeupCandidateView {
  markId: string;
  studentId: string;
  studentNumber: string;
  nameEn: string;
  nameAr: string;
  examId: string;
  examCode: string;
  examNameEn: string;
  examSubjectId: string;
  subjectCode: string;
  subjectNameEn: string;
  examStatus: string;
  scoreCenti: number | null;
}

export interface MakeupView {
  id: string;
  originalMarkId: string;
  studentId: string;
  studentNumber: string;
  nameEn: string;
  nameAr: string;
  examId: string;
  examCode: string;
  examNameEn: string;
  examSubjectId: string;
  subjectCode: string;
  subjectNameEn: string;
  makeupExamId: string | null;
  makeupMarkId: string | null;
  status: string;
  reason: string;
  includeInResult: boolean;
  decidedBy: string | null;
  decidedAt: Date | null;
  completedAt: Date | null;
}

async function registerView(register: {
  id: string;
  examId: string;
  examSubjectId: string;
  branchId: string;
  status: string;
  version: number;
  expectedCount: number;
  enteredCount: number;
  submittedBy: string | null;
  submittedAt: Date | null;
  reviewedBy: string | null;
  reviewedAt: Date | null;
  approvedBy: string | null;
  approvedAt: Date | null;
  returnedBy: string | null;
  returnedAt: Date | null;
  reviewReason: string | null;
  lockedBy: string | null;
  lockedAt: Date | null;
}): Promise<MarkRegisterView> {
  const exam = await withSqliteRetry(() =>
    prisma.exam.findFirst({
      where: { id: register.examId },
      include: { section: true },
    }),
  );
  const subject = await withSqliteRetry(() =>
    prisma.examSubject.findFirst({
      where: { id: register.examSubjectId },
      include: { subject: true },
    }),
  );
  if (!exam || !subject) throw notFound('Marks register references a missing examination');
  return {
    id: register.id,
    examId: register.examId,
    examSubjectId: register.examSubjectId,
    branchId: register.branchId,
    status: register.status,
    version: register.version,
    expectedCount: register.expectedCount,
    enteredCount: register.enteredCount,
    submittedBy: register.submittedBy,
    submittedAt: register.submittedAt,
    reviewedBy: register.reviewedBy,
    reviewedAt: register.reviewedAt,
    approvedBy: register.approvedBy,
    approvedAt: register.approvedAt,
    returnedBy: register.returnedBy,
    returnedAt: register.returnedAt,
    reviewReason: register.reviewReason,
    lockedBy: register.lockedBy,
    lockedAt: register.lockedAt,
    examCode: exam.code,
    examNameEn: exam.nameEn,
    examNameAr: exam.nameAr,
    subjectCode: subject.subject.code,
    subjectNameEn: subject.subject.nameEn,
    subjectNameAr: subject.subject.nameAr,
    sectionNameEn: exam.section.nameEn,
    sectionNameAr: exam.section.nameAr,
    examDate: exam.examDate,
  };
}

export async function listMarkRegisters(
  context: AuthContext,
  query: { branchId?: string; examId?: string; status?: string; subjectId?: string } = {},
): Promise<MarkRegisterView[]> {
  requirePermission(context, 'exam.view');
  const registers = await withSqliteRetry(() =>
    prisma.examMarkRegister.findMany({
      where: {
        organizationId: context.user.organizationId,
        ...(context.allBranches ? {} : { branchId: { in: [...context.branchIds] } }),
        ...(query.branchId ? { branchId: query.branchId } : {}),
        ...(query.examId ? { examId: query.examId } : {}),
        ...(query.status ? { status: query.status } : {}),
      },
      orderBy: [{ updatedAt: 'desc' }],
    }),
  );
  const filtered = query.subjectId
    ? await Promise.all(
        registers.map(async (register) => {
          const subject = await withSqliteRetry(() =>
            prisma.examSubject.findFirst({
              where: { id: register.examSubjectId, subjectId: query.subjectId },
              select: { id: true },
            }),
          );
          return subject ? register : null;
        }),
      ).then((items) => items.filter((item): item is (typeof registers)[number] => item !== null))
    : registers;
  return Promise.all(filtered.map(registerView));
}

export async function getMarkRegister(
  context: AuthContext,
  registerId: string,
): Promise<MarkRegisterDetailView> {
  requirePermission(context, 'exam.view');
  const register = await withSqliteRetry(() =>
    prisma.examMarkRegister.findFirst({
      where: { id: registerId, organizationId: context.user.organizationId },
    }),
  );
  if (!register) throw notFound('Marks register was not found');
  await assertExamBranch(context, register.branchId);
  const base = await registerView(register);
  const exam = await withSqliteRetry(() =>
    prisma.exam.findFirst({
      where: { id: register.examId },
      include: { section: true },
    }),
  );
  if (!exam) throw notFound('Examination was not found');
  const enrollments = await withSqliteRetry(() =>
    prisma.studentEnrollment.findMany({
      where: {
        organizationId: context.user.organizationId,
        branchId: exam.branchId,
        academicYearId: exam.academicYearId,
        sectionId: exam.sectionId,
        status: 'ACTIVE',
        enrollmentDate: { lte: exam.examDate },
      },
      include: { student: { include: { personProfile: true } } },
      orderBy: { student: { studentNumber: 'asc' } },
    }),
  );
  const marks = await withSqliteRetry(() =>
    prisma.examMark.findMany({
      where: {
        organizationId: context.user.organizationId,
        examId: register.examId,
        examSubjectId: register.examSubjectId,
      },
    }),
  );
  const markByStudent = new Map(marks.map((mark) => [mark.studentId, mark]));
  return {
    ...base,
    marks: enrollments.map((enrollment) => {
      const mark = markByStudent.get(enrollment.studentId);
      return {
        id: mark?.id ?? '',
        studentId: enrollment.studentId,
        enrollmentId: enrollment.id,
        studentNumber: enrollment.student.studentNumber,
        nameEn: enrollment.student.personProfile.nameEn,
        nameAr: enrollment.student.personProfile.nameAr ?? enrollment.student.personProfile.nameEn,
        scoreCenti: mark?.scoreCenti ?? null,
        examStatus: mark?.examStatus ?? 'NOT_ENTERED',
        excuseId: mark?.excuseId ?? null,
        remarks: mark?.remarks ?? null,
        version: mark?.version ?? 1,
      };
    }),
  };
}

export async function transitionMarkRegister(
  context: AuthContext,
  registerId: string,
  input: MarkRegisterAction,
): Promise<MarkRegisterDetailView> {
  const register = await withSqliteRetry(() =>
    prisma.examMarkRegister.findFirst({
      where: { id: registerId, organizationId: context.user.organizationId },
    }),
  );
  if (!register) throw notFound('Marks register was not found');
  await assertExamBranch(context, register.branchId);
  if (input.version !== undefined && input.version !== register.version) {
    throw conflict('The marks register was changed by another user; reload and try again');
  }
  const now = new Date();
  let data: Record<string, unknown> = {};
  if (input.action === 'SUBMIT') {
    requirePermission(context, 'exam.mark.submit');
    if (!['DRAFT', 'RETURNED'].includes(register.status)) {
      throw conflict('Only a draft or returned register can be submitted');
    }
    if (register.expectedCount <= 0) throw conflict('The register has no eligible students');
    const enteredCount = await withSqliteRetry(() =>
      prisma.examMark.count({
        where: {
          organizationId: context.user.organizationId,
          examId: register.examId,
          examSubjectId: register.examSubjectId,
          examStatus: { not: 'NOT_ENTERED' },
        },
      }),
    );
    if (enteredCount < register.expectedCount) {
      throw conflict('All eligible students must have a status or mark before submission');
    }
    data = {
      status: 'SUBMITTED',
      submittedBy: context.user.id,
      submittedAt: now,
      enteredCount,
      updatedBy: context.user.id,
      version: { increment: 1 },
    };
  } else if (input.action === 'RETURN') {
    requirePermission(context, 'exam.mark.review');
    if (register.status !== 'SUBMITTED')
      throw conflict('Only a submitted register can be returned');
    data = {
      status: 'RETURNED',
      returnedBy: context.user.id,
      returnedAt: now,
      reviewedBy: context.user.id,
      reviewedAt: now,
      reviewReason: input.reason,
      updatedBy: context.user.id,
      version: { increment: 1 },
    };
  } else if (input.action === 'APPROVE') {
    requirePermission(context, 'exam.mark.approve');
    if (register.status !== 'SUBMITTED')
      throw conflict('Only a submitted register can be approved');
    if (
      register.submittedBy === context.user.id &&
      !hasPermission(context, 'exam.mark.self_approve')
    ) {
      throw forbidden('You cannot approve a register you submitted');
    }
    data = {
      status: 'APPROVED',
      reviewedBy: context.user.id,
      reviewedAt: now,
      approvedBy: context.user.id,
      approvedAt: now,
      updatedBy: context.user.id,
      version: { increment: 1 },
    };
  } else if (input.action === 'LOCK') {
    requirePermission(context, 'exam.mark.approve');
    if (register.status !== 'APPROVED') throw conflict('Only an approved register can be locked');
    data = {
      status: 'LOCKED',
      lockedBy: context.user.id,
      lockedAt: now,
      updatedBy: context.user.id,
      version: { increment: 1 },
    };
  } else {
    requirePermission(context, 'exam.mark.reopen');
    if (!['APPROVED', 'LOCKED'].includes(register.status)) {
      throw conflict('Only an approved or locked register can be reopened');
    }
    data = {
      status: 'DRAFT',
      reviewReason: input.reason,
      updatedBy: context.user.id,
      version: { increment: 1 },
    };
  }
  try {
    await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const updated = await tx.examMarkRegister.updateMany({
          where: { id: registerId, version: register.version },
          data,
        });
        if (updated.count !== 1) {
          throw conflict('The marks register was changed by another user; reload and try again');
        }
        const action =
          input.action === 'SUBMIT'
            ? SECURITY_AUDIT_ACTIONS.examMarkSubmitted
            : input.action === 'RETURN'
              ? SECURITY_AUDIT_ACTIONS.examMarkReturned
              : input.action === 'APPROVE'
                ? SECURITY_AUDIT_ACTIONS.examMarkApproved
                : input.action === 'LOCK'
                  ? SECURITY_AUDIT_ACTIONS.examMarkApproved
                  : SECURITY_AUDIT_ACTIONS.examMarkRegisterReopened;
        await recordAuditEvent(tx, {
          organizationId: context.user.organizationId,
          branchId: register.branchId,
          actorType: 'user',
          actorId: context.user.id,
          action,
          entityType: 'ExamMarkRegister',
          entityId: registerId,
          details: { from: register.status, to: String(data.status), reason: input.reason ?? null },
        });
      }),
    );
    return getMarkRegister(context, registerId);
  } catch (error) {
    handleWriteError(error, 'The marks register could not be updated');
  }
}

async function makeupView(makeup: {
  id: string;
  originalMarkId: string;
  studentId: string;
  examId: string;
  examSubjectId: string;
  makeupExamId: string | null;
  makeupMarkId: string | null;
  status: string;
  reason: string;
  includeInResult: boolean;
  decidedBy: string | null;
  decidedAt: Date | null;
  completedAt: Date | null;
}): Promise<MakeupView> {
  const student = await withSqliteRetry(() =>
    prisma.student.findFirst({
      where: { id: makeup.studentId },
      include: { personProfile: true },
    }),
  );
  const exam = await withSqliteRetry(() => prisma.exam.findFirst({ where: { id: makeup.examId } }));
  const subject = await withSqliteRetry(() =>
    prisma.examSubject.findFirst({
      where: { id: makeup.examSubjectId },
      include: { subject: true },
    }),
  );
  if (!student || !exam || !subject) throw notFound('Makeup references a missing record');
  return {
    id: makeup.id,
    originalMarkId: makeup.originalMarkId,
    studentId: makeup.studentId,
    studentNumber: student.studentNumber,
    nameEn: student.personProfile.nameEn,
    nameAr: student.personProfile.nameAr ?? student.personProfile.nameEn,
    examId: makeup.examId,
    examCode: exam.code,
    examNameEn: exam.nameEn,
    examSubjectId: makeup.examSubjectId,
    subjectCode: subject.subject.code,
    subjectNameEn: subject.subject.nameEn,
    makeupExamId: makeup.makeupExamId,
    makeupMarkId: makeup.makeupMarkId,
    status: makeup.status,
    reason: makeup.reason,
    includeInResult: makeup.includeInResult,
    decidedBy: makeup.decidedBy,
    decidedAt: makeup.decidedAt,
    completedAt: makeup.completedAt,
  };
}

export async function listMakeupCandidates(context: AuthContext): Promise<MakeupCandidateView[]> {
  requirePermission(context, 'exam.makeup.manage');
  const marks = await withSqliteRetry(() =>
    prisma.examMark.findMany({
      where: {
        organizationId: context.user.organizationId,
        examStatus: { in: ['ABSENT', 'EXCUSED'] },
        ...(context.allBranches ? {} : { branchId: { in: [...context.branchIds] } }),
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    }),
  );
  const existing = await withSqliteRetry(() =>
    prisma.examMakeup.findMany({
      where: {
        organizationId: context.user.organizationId,
        originalMarkId: { in: marks.map((mark) => mark.id) },
      },
      select: { originalMarkId: true },
    }),
  );
  const used = new Set(existing.map((row) => row.originalMarkId));
  const candidates = marks.filter((mark) => !used.has(mark.id));
  return Promise.all(
    candidates.map(async (mark) => {
      const student = await withSqliteRetry(() =>
        prisma.student.findFirst({
          where: { id: mark.studentId },
          include: { personProfile: true },
        }),
      );
      const exam = await withSqliteRetry(() =>
        prisma.exam.findFirst({ where: { id: mark.examId } }),
      );
      const subject = await withSqliteRetry(() =>
        prisma.examSubject.findFirst({
          where: { id: mark.examSubjectId },
          include: { subject: true },
        }),
      );
      return {
        markId: mark.id,
        studentId: mark.studentId,
        studentNumber: student?.studentNumber ?? '',
        nameEn: student?.personProfile.nameEn ?? '',
        nameAr: student?.personProfile.nameAr ?? student?.personProfile.nameEn ?? '',
        examId: mark.examId,
        examCode: exam?.code ?? '',
        examNameEn: exam?.nameEn ?? '',
        examSubjectId: mark.examSubjectId,
        subjectCode: subject?.subject.code ?? '',
        subjectNameEn: subject?.subject.nameEn ?? '',
        examStatus: mark.examStatus,
        scoreCenti: mark.scoreCenti,
      };
    }),
  );
}

export async function listMakeups(
  context: AuthContext,
  query: { branchId?: string; status?: string } = {},
): Promise<MakeupView[]> {
  requirePermission(context, 'exam.makeup.manage');
  const makeups = await withSqliteRetry(() =>
    prisma.examMakeup.findMany({
      where: {
        organizationId: context.user.organizationId,
        ...(context.allBranches ? {} : { branchId: { in: [...context.branchIds] } }),
        ...(query.branchId ? { branchId: query.branchId } : {}),
        ...(query.status ? { status: query.status } : {}),
      },
      orderBy: { createdAt: 'desc' },
    }),
  );
  return Promise.all(makeups.map(makeupView));
}

export async function requestMakeup(
  context: AuthContext,
  input: MakeupRequest,
): Promise<MakeupView> {
  requirePermission(context, 'exam.makeup.manage');
  const mark = await withSqliteRetry(() =>
    prisma.examMark.findFirst({
      where: { id: input.markId, organizationId: context.user.organizationId },
    }),
  );
  if (!mark) throw notFound('Exam mark was not found');
  await assertExamBranch(context, mark.branchId);
  if (!['ABSENT', 'EXCUSED'].includes(mark.examStatus)) {
    throw conflict('A makeup can be requested only for an absent or excused examination');
  }
  const existing = await withSqliteRetry(() =>
    prisma.examMakeup.findFirst({ where: { originalMarkId: mark.id } }),
  );
  if (existing) throw conflict('A makeup record already exists for this mark');
  try {
    const created = await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const makeup = await tx.examMakeup.create({
          data: {
            organizationId: context.user.organizationId,
            branchId: mark.branchId,
            originalMarkId: mark.id,
            studentId: mark.studentId,
            examId: mark.examId,
            examSubjectId: mark.examSubjectId,
            reason: input.reason,
            createdBy: context.user.id,
          },
        });
        await tx.examMark.update({
          where: { id: mark.id },
          data: { examStatus: 'MAKEUP_REQUIRED', version: { increment: 1 } },
        });
        await tx.examMarkHistory.create({
          data: {
            organizationId: context.user.organizationId,
            examMarkId: mark.id,
            changeType: 'UPDATED',
            fromScoreCenti: mark.scoreCenti,
            toScoreCenti: mark.scoreCenti,
            fromIsAbsent: mark.isAbsent,
            toIsAbsent: mark.isAbsent,
            fromExamStatus: mark.examStatus,
            toExamStatus: 'MAKEUP_REQUIRED',
            reason: input.reason,
            actorId: context.user.id,
          },
        });
        await recordAuditEvent(tx, {
          organizationId: context.user.organizationId,
          branchId: mark.branchId,
          actorType: 'user',
          actorId: context.user.id,
          action: SECURITY_AUDIT_ACTIONS.examMakeupRequested,
          entityType: 'ExamMakeup',
          entityId: makeup.id,
          details: { markId: mark.id, reason: input.reason },
        });
        return makeup;
      }),
    );
    return makeupView(created);
  } catch (error) {
    handleWriteError(error, 'The makeup examination could not be requested');
  }
}

export async function transitionMakeup(
  context: AuthContext,
  makeupId: string,
  input: MakeupDecision,
): Promise<MakeupView> {
  requirePermission(context, 'exam.makeup.manage');
  const makeup = await withSqliteRetry(() =>
    prisma.examMakeup.findFirst({
      where: { id: makeupId, organizationId: context.user.organizationId },
    }),
  );
  if (!makeup) throw notFound('Makeup examination was not found');
  await assertExamBranch(context, makeup.branchId);
  const now = new Date();
  let data: Record<string, unknown> = {};
  if (input.action === 'APPROVE') {
    if (makeup.status !== 'REQUESTED') throw conflict('Only a requested makeup can be approved');
    data = {
      status: 'APPROVED',
      decidedBy: context.user.id,
      decidedAt: now,
      updatedBy: context.user.id,
    };
  } else if (input.action === 'SCHEDULE') {
    if (!['APPROVED', 'REQUESTED'].includes(makeup.status)) {
      throw conflict('Only a requested or approved makeup can be scheduled');
    }
    const makeupExam = await withSqliteRetry(() =>
      prisma.exam.findFirst({
        where: {
          id: input.makeupExamId!,
          organizationId: context.user.organizationId,
          branchId: makeup.branchId,
        },
        include: { section: true },
      }),
    );
    if (!makeupExam) throw notFound('Makeup examination event was not found');
    const original = await withSqliteRetry(() =>
      prisma.exam.findFirst({ where: { id: makeup.examId } }),
    );
    if (original && makeupExam.sectionId !== original.sectionId) {
      throw conflict('The makeup examination must use the same section');
    }
    data = {
      status: 'SCHEDULED',
      makeupExamId: input.makeupExamId,
      decidedBy: context.user.id,
      decidedAt: now,
      updatedBy: context.user.id,
    };
  } else if (input.action === 'COMPLETE') {
    if (makeup.status !== 'SCHEDULED') throw conflict('Only a scheduled makeup can be completed');
    const makeupMark = await withSqliteRetry(() =>
      prisma.examMark.findFirst({
        where: {
          id: input.makeupMarkId!,
          organizationId: context.user.organizationId,
          studentId: makeup.studentId,
          examId: makeup.makeupExamId!,
        },
      }),
    );
    if (!makeupMark) throw notFound('Makeup mark was not found for this student and exam');
    const [originalSubject, makeupSubject] = await Promise.all([
      withSqliteRetry(() => prisma.examSubject.findFirst({ where: { id: makeup.examSubjectId } })),
      withSqliteRetry(() =>
        prisma.examSubject.findFirst({ where: { id: makeupMark.examSubjectId } }),
      ),
    ]);
    if (
      !originalSubject ||
      !makeupSubject ||
      originalSubject.subjectId !== makeupSubject.subjectId
    ) {
      throw conflict('The makeup mark must use the same subject');
    }
    data = {
      status: 'COMPLETED',
      makeupMarkId: input.makeupMarkId,
      includeInResult: input.includeInResult ?? false,
      completedAt: now,
      decidedBy: context.user.id,
      decidedAt: now,
      updatedBy: context.user.id,
    };
    await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        await tx.examMark.update({
          where: { id: makeup.originalMarkId },
          data: { examStatus: 'MAKEUP_COMPLETED', version: { increment: 1 } },
        });
        await tx.examMarkHistory.create({
          data: {
            organizationId: context.user.organizationId,
            examMarkId: makeup.originalMarkId,
            changeType: 'UPDATED',
            fromScoreCenti: null,
            toScoreCenti: null,
            fromExamStatus: 'MAKEUP_REQUIRED',
            toExamStatus: 'MAKEUP_COMPLETED',
            reason: input.reason ?? 'Makeup completed',
            actorId: context.user.id,
          },
        });
      }),
    );
  } else {
    if (makeup.status === 'COMPLETED') throw conflict('A completed makeup cannot be cancelled');
    data = {
      status: 'CANCELLED',
      reason: input.reason ?? makeup.reason,
      decidedBy: context.user.id,
      decidedAt: now,
      updatedBy: context.user.id,
    };
  }
  try {
    const updated = await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const result = await tx.examMakeup.update({ where: { id: makeupId }, data });
        await recordAuditEvent(tx, {
          organizationId: context.user.organizationId,
          branchId: makeup.branchId,
          actorType: 'user',
          actorId: context.user.id,
          action:
            input.action === 'COMPLETE'
              ? SECURITY_AUDIT_ACTIONS.examMakeupCompleted
              : SECURITY_AUDIT_ACTIONS.examMakeupApproved,
          entityType: 'ExamMakeup',
          entityId: makeupId,
          details: { from: makeup.status, to: String(data.status), reason: input.reason ?? null },
        });
        return result;
      }),
    );
    return makeupView(updated);
  } catch (error) {
    handleWriteError(error, 'The makeup examination could not be updated');
  }
}
