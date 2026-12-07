import 'server-only';
import { prisma } from '../db';
import { recordAuditEvent } from '../audit';
import { withSqliteRetry } from '../sqlite-retry';
import { assertBranchAccess, hasPermission } from '../security/authorization';
import { isAssignedTeacher } from './management';
import { SecurityError } from '../security/errors';
import { SECURITY_AUDIT_ACTIONS } from '../security/constants';
import type { AuthContext } from '../security/session';
import type {
  createExamSchema,
  createExamSubjectSchema,
  createGradingBandSchema,
  createGradingScaleSchema,
  createSubjectSchema,
  saveExamMarksSchema,
  updateExamSchema,
  updateExamSubjectSchema,
  updateGradingBandSchema,
  updateGradingScaleSchema,
  updateSubjectSchema,
} from './schemas';
import type { z } from 'zod';

type CreateSubjectInput = z.infer<typeof createSubjectSchema>;
type UpdateSubjectInput = z.infer<typeof updateSubjectSchema>;
type CreateGradingScaleInput = z.infer<typeof createGradingScaleSchema>;
type UpdateGradingScaleInput = z.infer<typeof updateGradingScaleSchema>;
type CreateGradingBandInput = z.infer<typeof createGradingBandSchema>;
type UpdateGradingBandInput = z.infer<typeof updateGradingBandSchema>;
type CreateExamInput = z.infer<typeof createExamSchema>;
type UpdateExamInput = z.infer<typeof updateExamSchema>;
type CreateExamSubjectInput = z.infer<typeof createExamSubjectSchema>;
type UpdateExamSubjectInput = z.infer<typeof updateExamSubjectSchema>;
type SaveExamMarksInput = z.infer<typeof saveExamMarksSchema>;

export interface SubjectView {
  id: string;
  code: string;
  nameEn: string;
  nameAr: string;
  isActive: boolean;
}

export interface GradingBandView {
  id: string;
  labelEn: string;
  labelAr: string;
  minBasisPoints: number;
  maxBasisPoints: number;
  displayOrder: number;
}

export interface GradingScaleView {
  id: string;
  code: string;
  nameEn: string;
  nameAr: string;
  isActive: boolean;
  bands: GradingBandView[];
}

export interface ExamListView {
  id: string;
  code: string;
  nameEn: string;
  nameAr: string;
  assessmentType: string;
  examDate: Date;
  status: string;
  branchId: string;
  sectionNameEn: string;
  sectionNameAr: string;
  gradeNameEn: string;
  gradeNameAr: string;
  academicYearName: string;
  subjectCount: number;
  markCount: number;
}

export interface ExamSubjectView {
  id: string;
  subjectId: string;
  code: string;
  nameEn: string;
  nameAr: string;
  maxMarkCenti: number;
  passMarkCenti: number | null;
  weightBasisPoints: number | null;
  displayOrder: number;
}

export interface ExamStudentView {
  studentId: string;
  enrollmentId: string;
  studentNumber: string;
  nameEn: string;
  nameAr: string;
}

export interface ExamMarkView {
  id: string;
  examSubjectId: string;
  studentId: string;
  enrollmentId: string;
  scoreCenti: number | null;
  isAbsent: boolean;
  examStatus: string;
  excuseId: string | null;
  remarks: string | null;
  version: number;
}

export interface ExamStatusHistoryView {
  id: string;
  fromStatus: string | null;
  toStatus: string;
  reason: string | null;
  actorId: string;
  createdAt: Date;
}

export interface ExamDetailView {
  id: string;
  branchId: string;
  academicYearId: string;
  sectionId: string;
  termId: string | null;
  gradingScaleId: string | null;
  code: string;
  nameEn: string;
  nameAr: string;
  assessmentType: string;
  examDate: Date;
  periodId: string | null;
  assessmentCategoryId: string | null;
  startTime: string | null;
  durationMinutes: number | null;
  roomId: string | null;
  termExceptionReason: string | null;
  isCancelled: boolean;
  cancelReason: string | null;
  status: string;
  version: number;
  sectionNameEn: string;
  sectionNameAr: string;
  gradeNameEn: string;
  gradeNameAr: string;
  academicYearName: string;
  termNameEn: string | null;
  termNameAr: string | null;
  gradingScaleNameEn: string | null;
  gradingScaleNameAr: string | null;
  gradingBands: GradingBandView[];
  subjects: ExamSubjectView[];
  students: ExamStudentView[];
  marks: ExamMarkView[];
  statusHistory: ExamStatusHistoryView[];
}

export interface ExamSubjectResult {
  examSubjectId: string;
  subjectCode: string;
  subjectNameEn: string;
  subjectNameAr: string;
  scoreCenti: number | null;
  maxMarkCenti: number;
  passMarkCenti: number | null;
  examStatus: string;
  isAbsent: boolean;
  isExcused: boolean;
  isMissing: boolean;
  percentageBasisPoints: number | null;
  gradeLabelEn: string | null;
  gradeLabelAr: string | null;
  belowConfiguredPassMark: boolean;
}

export interface ExamStudentResult {
  studentId: string;
  studentNumber: string;
  nameEn: string;
  nameAr: string;
  subjects: ExamSubjectResult[];
  enteredSubjectCount: number;
  missingSubjectCount: number;
  totalScoreCenti: number;
  totalMaxCenti: number;
  percentageBasisPoints: number | null;
  gradeLabelEn: string | null;
  gradeLabelAr: string | null;
}

export interface ExamResultsView {
  exam: ExamDetailView;
  results: ExamStudentResult[];
}

function forbidden(message = 'You do not have permission to perform this action'): SecurityError {
  return new SecurityError(403, 'forbidden', message);
}

function notFound(message: string): SecurityError {
  return new SecurityError(404, 'not_found', message);
}

function conflict(message: string): SecurityError {
  return new SecurityError(409, 'conflict', message);
}

function requirePermission(context: AuthContext, permission: string): void {
  if (!hasPermission(context, permission)) throw forbidden();
}

function requireAnyPermission(context: AuthContext, permissions: readonly string[]): void {
  if (!permissions.some((permission) => hasPermission(context, permission))) throw forbidden();
}

function requireAllBranches(context: AuthContext): void {
  if (!context.allBranches) {
    throw forbidden('This organization-wide action requires all-branch access');
  }
}

function handleWriteError(error: unknown, fallback: string): never {
  const message = error instanceof Error ? error.message : '';
  if (message.includes('UNIQUE constraint failed') || message.includes('Unique constraint')) {
    throw conflict('A record with the same code or name already exists in this scope');
  }
  if (message.includes('FOREIGN KEY constraint failed')) {
    throw conflict('A related record does not belong to this organization or branch');
  }
  if (error instanceof SecurityError) throw error;
  console.error('Exam write failed without exposing internal details.');
  throw new SecurityError(500, 'server_error', fallback);
}

export function centiToText(value: number | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const whole = Math.trunc(value / 100);
  const fraction = Math.abs(value % 100);
  return `${whole}.${String(fraction).padStart(2, '0')}`;
}

function percentage(scoreCenti: number, maxMarkCenti: number): number {
  if (maxMarkCenti <= 0) return 0;
  return Math.round((scoreCenti * 10000) / maxMarkCenti);
}

function gradeFor(
  percentageBasisPoints: number | null,
  bands: GradingBandView[],
): { labelEn: string | null; labelAr: string | null } {
  if (percentageBasisPoints === null) return { labelEn: null, labelAr: null };
  const band = bands.find(
    (entry) =>
      percentageBasisPoints >= entry.minBasisPoints &&
      percentageBasisPoints <= entry.maxBasisPoints,
  );
  return band ? { labelEn: band.labelEn, labelAr: band.labelAr } : { labelEn: null, labelAr: null };
}

async function loadExam(context: AuthContext, examId: string) {
  const exam = await withSqliteRetry(() =>
    prisma.exam.findFirst({
      where: { id: examId, organizationId: context.user.organizationId },
      include: {
        section: { include: { grade: true } },
        academicYear: true,
        term: true,
        gradingScale: {
          include: { bands: { orderBy: [{ displayOrder: 'asc' }, { minBasisPoints: 'asc' }] } },
        },
        subjects: {
          include: { subject: true },
          orderBy: [{ displayOrder: 'asc' }, { createdAt: 'asc' }],
        },
        marks: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
      },
    }),
  );
  if (!exam) throw notFound('Exam was not found');
  await assertBranchAccess(context, exam.branchId);
  return exam;
}

async function examDetail(context: AuthContext, examId: string): Promise<ExamDetailView> {
  const exam = await loadExam(context, examId);
  const enrollments = await withSqliteRetry(() =>
    prisma.studentEnrollment.findMany({
      where: {
        organizationId: context.user.organizationId,
        branchId: exam.branchId,
        academicYearId: exam.academicYearId,
        sectionId: exam.sectionId,
        status: 'ACTIVE',
      },
      include: { student: { include: { personProfile: true } } },
      orderBy: { student: { studentNumber: 'asc' } },
    }),
  );
  return {
    id: exam.id,
    branchId: exam.branchId,
    academicYearId: exam.academicYearId,
    sectionId: exam.sectionId,
    termId: exam.termId,
    gradingScaleId: exam.gradingScaleId,
    code: exam.code,
    nameEn: exam.nameEn,
    nameAr: exam.nameAr,
    assessmentType: exam.assessmentType,
    examDate: exam.examDate,
    periodId: exam.periodId,
    assessmentCategoryId: exam.assessmentCategoryId,
    startTime: exam.startTime,
    durationMinutes: exam.durationMinutes,
    roomId: exam.roomId,
    termExceptionReason: exam.termExceptionReason,
    isCancelled: exam.isCancelled,
    cancelReason: exam.cancelReason,
    status: exam.status,
    version: exam.version,
    sectionNameEn: exam.section.nameEn,
    sectionNameAr: exam.section.nameAr,
    gradeNameEn: exam.section.grade.nameEn,
    gradeNameAr: exam.section.grade.nameAr,
    academicYearName: exam.academicYear.name,
    termNameEn: exam.term?.nameEn ?? null,
    termNameAr: exam.term?.nameAr ?? null,
    gradingScaleNameEn: exam.gradingScale?.nameEn ?? null,
    gradingScaleNameAr: exam.gradingScale?.nameAr ?? null,
    gradingBands:
      exam.gradingScale?.bands.map((band) => ({
        id: band.id,
        labelEn: band.labelEn,
        labelAr: band.labelAr,
        minBasisPoints: band.minBasisPoints,
        maxBasisPoints: band.maxBasisPoints,
        displayOrder: band.displayOrder,
      })) ?? [],
    subjects: exam.subjects.map((subject) => ({
      id: subject.id,
      subjectId: subject.subjectId,
      code: subject.subject.code,
      nameEn: subject.subject.nameEn,
      nameAr: subject.subject.nameAr,
      maxMarkCenti: subject.maxMarkCenti,
      passMarkCenti: subject.passMarkCenti,
      weightBasisPoints: subject.weightBasisPoints,
      displayOrder: subject.displayOrder,
    })),
    students: enrollments.map((enrollment) => ({
      studentId: enrollment.studentId,
      enrollmentId: enrollment.id,
      studentNumber: enrollment.student.studentNumber,
      nameEn: enrollment.student.personProfile.nameEn,
      nameAr: enrollment.student.personProfile.nameAr ?? enrollment.student.personProfile.nameEn,
    })),
    marks: exam.marks.map((mark) => ({
      id: mark.id,
      examSubjectId: mark.examSubjectId,
      studentId: mark.studentId,
      enrollmentId: mark.enrollmentId,
      scoreCenti: mark.scoreCenti,
      isAbsent: mark.isAbsent,
      examStatus: mark.examStatus,
      excuseId: mark.excuseId,
      remarks: mark.remarks,
      version: mark.version,
    })),
    statusHistory: exam.statusHistory.map((entry) => ({
      id: entry.id,
      fromStatus: entry.fromStatus,
      toStatus: entry.toStatus,
      reason: entry.reason,
      actorId: entry.actorId,
      createdAt: entry.createdAt,
    })),
  };
}

export async function listSubjects(context: AuthContext): Promise<SubjectView[]> {
  requireAnyPermission(context, ['exam.settings.manage', 'exam.view']);
  const subjects = await withSqliteRetry(() =>
    prisma.subject.findMany({
      where: { organizationId: context.user.organizationId },
      orderBy: [{ isActive: 'desc' }, { code: 'asc' }],
    }),
  );
  return subjects.map((subject) => ({
    id: subject.id,
    code: subject.code,
    nameEn: subject.nameEn,
    nameAr: subject.nameAr,
    isActive: subject.isActive,
  }));
}

export async function createSubject(
  context: AuthContext,
  input: CreateSubjectInput,
): Promise<SubjectView> {
  requirePermission(context, 'exam.settings.manage');
  requireAllBranches(context);
  try {
    const subject = await withSqliteRetry(() =>
      prisma.subject.create({
        data: {
          organizationId: context.user.organizationId,
          code: input.code,
          nameEn: input.nameEn,
          nameAr: input.nameAr,
        },
      }),
    );
    await recordAuditEvent(prisma, {
      organizationId: context.user.organizationId,
      actorType: 'user',
      actorId: context.user.id,
      action: SECURITY_AUDIT_ACTIONS.examSettingsUpdated,
      entityType: 'Subject',
      entityId: subject.id,
      details: { operation: 'created', code: subject.code },
    });
    return {
      id: subject.id,
      code: subject.code,
      nameEn: subject.nameEn,
      nameAr: subject.nameAr,
      isActive: subject.isActive,
    };
  } catch (error) {
    handleWriteError(error, 'The subject could not be created');
  }
}

export async function updateSubject(
  context: AuthContext,
  subjectId: string,
  input: UpdateSubjectInput,
): Promise<SubjectView> {
  requirePermission(context, 'exam.settings.manage');
  requireAllBranches(context);
  try {
    const existing = await withSqliteRetry(() =>
      prisma.subject.findFirst({
        where: { id: subjectId, organizationId: context.user.organizationId },
      }),
    );
    if (!existing) throw notFound('Subject was not found');
    const subject = await withSqliteRetry(() =>
      prisma.subject.update({ where: { id: subjectId }, data: input }),
    );
    await recordAuditEvent(prisma, {
      organizationId: context.user.organizationId,
      actorType: 'user',
      actorId: context.user.id,
      action: SECURITY_AUDIT_ACTIONS.examSettingsUpdated,
      entityType: 'Subject',
      entityId: subject.id,
      details: { operation: 'updated' },
    });
    return {
      id: subject.id,
      code: subject.code,
      nameEn: subject.nameEn,
      nameAr: subject.nameAr,
      isActive: subject.isActive,
    };
  } catch (error) {
    handleWriteError(error, 'The subject could not be updated');
  }
}

export async function listGradingScales(context: AuthContext): Promise<GradingScaleView[]> {
  requireAnyPermission(context, ['exam.settings.manage', 'exam.view']);
  const scales = await withSqliteRetry(() =>
    prisma.gradingScale.findMany({
      where: { organizationId: context.user.organizationId },
      include: { bands: { orderBy: [{ displayOrder: 'asc' }, { minBasisPoints: 'asc' }] } },
      orderBy: [{ isActive: 'desc' }, { code: 'asc' }],
    }),
  );
  return scales.map((scale) => ({
    id: scale.id,
    code: scale.code,
    nameEn: scale.nameEn,
    nameAr: scale.nameAr,
    isActive: scale.isActive,
    bands: scale.bands.map((band) => ({
      id: band.id,
      labelEn: band.labelEn,
      labelAr: band.labelAr,
      minBasisPoints: band.minBasisPoints,
      maxBasisPoints: band.maxBasisPoints,
      displayOrder: band.displayOrder,
    })),
  }));
}

export async function createGradingScale(
  context: AuthContext,
  input: CreateGradingScaleInput,
): Promise<GradingScaleView> {
  requirePermission(context, 'exam.settings.manage');
  requireAllBranches(context);
  try {
    const scale = await withSqliteRetry(() =>
      prisma.gradingScale.create({
        data: {
          organizationId: context.user.organizationId,
          code: input.code,
          nameEn: input.nameEn,
          nameAr: input.nameAr,
        },
      }),
    );
    await recordAuditEvent(prisma, {
      organizationId: context.user.organizationId,
      actorType: 'user',
      actorId: context.user.id,
      action: SECURITY_AUDIT_ACTIONS.examSettingsUpdated,
      entityType: 'GradingScale',
      entityId: scale.id,
      details: { operation: 'created', code: scale.code },
    });
    return {
      id: scale.id,
      code: scale.code,
      nameEn: scale.nameEn,
      nameAr: scale.nameAr,
      isActive: scale.isActive,
      bands: [],
    };
  } catch (error) {
    handleWriteError(error, 'The grading scale could not be created');
  }
}

export async function updateGradingScale(
  context: AuthContext,
  scaleId: string,
  input: UpdateGradingScaleInput,
): Promise<GradingScaleView> {
  requirePermission(context, 'exam.settings.manage');
  requireAllBranches(context);
  try {
    const existing = await withSqliteRetry(() =>
      prisma.gradingScale.findFirst({
        where: { id: scaleId, organizationId: context.user.organizationId },
      }),
    );
    if (!existing) throw notFound('Grading scale was not found');
    const scale = await withSqliteRetry(() =>
      prisma.gradingScale.update({ where: { id: scaleId }, data: input }),
    );
    await recordAuditEvent(prisma, {
      organizationId: context.user.organizationId,
      actorType: 'user',
      actorId: context.user.id,
      action: SECURITY_AUDIT_ACTIONS.examSettingsUpdated,
      entityType: 'GradingScale',
      entityId: scale.id,
      details: { operation: 'updated' },
    });
    return {
      id: scale.id,
      code: scale.code,
      nameEn: scale.nameEn,
      nameAr: scale.nameAr,
      isActive: scale.isActive,
      bands: [],
    };
  } catch (error) {
    handleWriteError(error, 'The grading scale could not be updated');
  }
}

export async function createGradingBand(
  context: AuthContext,
  input: CreateGradingBandInput,
): Promise<GradingBandView> {
  requirePermission(context, 'exam.settings.manage');
  requireAllBranches(context);
  try {
    const scale = await withSqliteRetry(() =>
      prisma.gradingScale.findFirst({
        where: { id: input.gradingScaleId, organizationId: context.user.organizationId },
        include: { bands: true },
      }),
    );
    if (!scale) throw notFound('Grading scale was not found');
    if (
      scale.bands.some(
        (band) =>
          input.minBasisPoints <= band.maxBasisPoints &&
          input.maxBasisPoints >= band.minBasisPoints,
      )
    ) {
      throw conflict('Grading bands must not overlap');
    }
    const band = await withSqliteRetry(() =>
      prisma.gradingScaleBand.create({
        data: {
          organizationId: context.user.organizationId,
          gradingScaleId: input.gradingScaleId,
          labelEn: input.labelEn,
          labelAr: input.labelAr,
          minBasisPoints: input.minBasisPoints,
          maxBasisPoints: input.maxBasisPoints,
          displayOrder: input.displayOrder ?? 0,
        },
      }),
    );
    await recordAuditEvent(prisma, {
      organizationId: context.user.organizationId,
      actorType: 'user',
      actorId: context.user.id,
      action: SECURITY_AUDIT_ACTIONS.examSettingsUpdated,
      entityType: 'GradingScaleBand',
      entityId: band.id,
      details: { operation: 'created', gradingScaleId: input.gradingScaleId },
    });
    return {
      id: band.id,
      labelEn: band.labelEn,
      labelAr: band.labelAr,
      minBasisPoints: band.minBasisPoints,
      maxBasisPoints: band.maxBasisPoints,
      displayOrder: band.displayOrder,
    };
  } catch (error) {
    handleWriteError(error, 'The grading band could not be created');
  }
}

export async function updateGradingBand(
  context: AuthContext,
  bandId: string,
  input: UpdateGradingBandInput,
): Promise<GradingBandView> {
  requirePermission(context, 'exam.settings.manage');
  requireAllBranches(context);
  try {
    const existing = await withSqliteRetry(() =>
      prisma.gradingScaleBand.findFirst({
        where: { id: bandId, organizationId: context.user.organizationId },
        include: { gradingScale: { include: { bands: true } } },
      }),
    );
    if (!existing) throw notFound('Grading band was not found');
    const min = input.minBasisPoints ?? existing.minBasisPoints;
    const max = input.maxBasisPoints ?? existing.maxBasisPoints;
    if (min >= max) throw conflict('Minimum percentage must be lower than maximum percentage');
    if (
      existing.gradingScale.bands.some(
        (band) => band.id !== bandId && min <= band.maxBasisPoints && max >= band.minBasisPoints,
      )
    ) {
      throw conflict('Grading bands must not overlap');
    }
    const band = await withSqliteRetry(() =>
      prisma.gradingScaleBand.update({ where: { id: bandId }, data: input }),
    );
    await recordAuditEvent(prisma, {
      organizationId: context.user.organizationId,
      actorType: 'user',
      actorId: context.user.id,
      action: SECURITY_AUDIT_ACTIONS.examSettingsUpdated,
      entityType: 'GradingScaleBand',
      entityId: band.id,
      details: { operation: 'updated' },
    });
    return {
      id: band.id,
      labelEn: band.labelEn,
      labelAr: band.labelAr,
      minBasisPoints: band.minBasisPoints,
      maxBasisPoints: band.maxBasisPoints,
      displayOrder: band.displayOrder,
    };
  } catch (error) {
    handleWriteError(error, 'The grading band could not be updated');
  }
}

export interface ListExamQuery {
  branchId?: string;
  academicYearId?: string;
  sectionId?: string;
  status?: string;
  search?: string;
}

export async function listExams(
  context: AuthContext,
  query: ListExamQuery = {},
): Promise<ExamListView[]> {
  requirePermission(context, 'exam.view');
  const exams = await withSqliteRetry(() =>
    prisma.exam.findMany({
      where: {
        organizationId: context.user.organizationId,
        ...(context.allBranches ? {} : { branchId: { in: [...context.branchIds] } }),
        ...(query.branchId ? { branchId: query.branchId } : {}),
        ...(query.academicYearId ? { academicYearId: query.academicYearId } : {}),
        ...(query.sectionId ? { sectionId: query.sectionId } : {}),
        ...(query.status ? { status: query.status } : {}),
        ...(query.search
          ? {
              OR: [
                { code: { contains: query.search } },
                { nameEn: { contains: query.search } },
                { nameAr: { contains: query.search } },
              ],
            }
          : {}),
      },
      include: {
        section: { include: { grade: true } },
        academicYear: true,
        _count: { select: { subjects: true, marks: true } },
      },
      orderBy: [{ examDate: 'desc' }, { createdAt: 'desc' }],
    }),
  );
  return exams.map((exam) => ({
    id: exam.id,
    code: exam.code,
    nameEn: exam.nameEn,
    nameAr: exam.nameAr,
    assessmentType: exam.assessmentType,
    examDate: exam.examDate,
    status: exam.status,
    branchId: exam.branchId,
    sectionNameEn: exam.section.nameEn,
    sectionNameAr: exam.section.nameAr,
    gradeNameEn: exam.section.grade.nameEn,
    gradeNameAr: exam.section.grade.nameAr,
    academicYearName: exam.academicYear.name,
    subjectCount: exam._count.subjects,
    markCount: exam._count.marks,
  }));
}

export async function getExam(context: AuthContext, examId: string): Promise<ExamDetailView> {
  requirePermission(context, 'exam.view');
  return examDetail(context, examId);
}

export async function createExam(
  context: AuthContext,
  input: CreateExamInput,
): Promise<ExamDetailView> {
  requirePermission(context, 'exam.manage');
  const section = await withSqliteRetry(() =>
    prisma.section.findFirst({
      where: { id: input.sectionId, organizationId: context.user.organizationId },
      include: { academicYear: true },
    }),
  );
  if (!section) throw notFound('Section was not found');
  await assertBranchAccess(context, section.branchId);
  const termId = input.termId;
  if (termId) {
    const term = await withSqliteRetry(() =>
      prisma.academicTerm.findFirst({
        where: {
          id: termId,
          organizationId: context.user.organizationId,
          academicYearId: section.academicYearId,
        },
      }),
    );
    if (!term) throw conflict('The academic term does not belong to the section academic year');
  }
  const gradingScaleId = input.gradingScaleId;
  if (gradingScaleId) {
    const scale = await withSqliteRetry(() =>
      prisma.gradingScale.findFirst({
        where: { id: gradingScaleId, organizationId: context.user.organizationId },
      }),
    );
    if (!scale) throw conflict('The grading scale does not belong to this organization');
  }
  try {
    const exam = await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const created = await tx.exam.create({
          data: {
            organizationId: context.user.organizationId,
            branchId: section.branchId,
            academicYearId: section.academicYearId,
            sectionId: section.id,
            termId: input.termId ?? null,
            gradingScaleId: input.gradingScaleId ?? null,
            code: input.code,
            nameEn: input.nameEn,
            nameAr: input.nameAr,
            assessmentType: input.assessmentType,
            examDate: input.examDate,
            isMakeup: input.isMakeup ?? false,
            createdBy: context.user.id,
          },
        });
        await tx.examStatusHistory.create({
          data: {
            organizationId: context.user.organizationId,
            examId: created.id,
            fromStatus: null,
            toStatus: 'DRAFT',
            actorId: context.user.id,
          },
        });
        await recordAuditEvent(tx, {
          organizationId: context.user.organizationId,
          branchId: section.branchId,
          actorType: 'user',
          actorId: context.user.id,
          action: SECURITY_AUDIT_ACTIONS.examCreated,
          entityType: 'Exam',
          entityId: created.id,
          details: { code: created.code, sectionId: created.sectionId },
        });
        return created;
      }),
    );
    return examDetail(context, exam.id);
  } catch (error) {
    handleWriteError(error, 'The exam could not be created');
  }
}

export async function updateExam(
  context: AuthContext,
  examId: string,
  input: UpdateExamInput,
): Promise<ExamDetailView> {
  requirePermission(context, 'exam.manage');
  const exam = await loadExam(context, examId);
  if (exam.status !== 'DRAFT') throw conflict('Only draft exams can be edited');
  const termId = input.termId;
  if (termId) {
    const term = await withSqliteRetry(() =>
      prisma.academicTerm.findFirst({
        where: {
          id: termId,
          organizationId: context.user.organizationId,
          academicYearId: exam.academicYearId,
        },
      }),
    );
    if (!term) throw conflict('The academic term does not belong to the exam academic year');
  }
  const gradingScaleId = input.gradingScaleId;
  if (gradingScaleId) {
    const scale = await withSqliteRetry(() =>
      prisma.gradingScale.findFirst({
        where: { id: gradingScaleId, organizationId: context.user.organizationId },
      }),
    );
    if (!scale) throw conflict('The grading scale does not belong to this organization');
  }
  try {
    await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        await tx.exam.update({
          where: { id: examId },
          data: { ...input, updatedBy: context.user.id, version: { increment: 1 } },
        });
        await recordAuditEvent(tx, {
          organizationId: context.user.organizationId,
          branchId: exam.branchId,
          actorType: 'user',
          actorId: context.user.id,
          action: SECURITY_AUDIT_ACTIONS.examUpdated,
          entityType: 'Exam',
          entityId: examId,
        });
      }),
    );
    return examDetail(context, examId);
  } catch (error) {
    handleWriteError(error, 'The exam could not be updated');
  }
}

export async function addExamSubject(
  context: AuthContext,
  examId: string,
  input: CreateExamSubjectInput,
): Promise<ExamDetailView> {
  requirePermission(context, 'exam.manage');
  const exam = await loadExam(context, examId);
  if (exam.status !== 'DRAFT') throw conflict('Only draft exams can be changed');
  const subject = await withSqliteRetry(() =>
    prisma.subject.findFirst({
      where: { id: input.subjectId, organizationId: context.user.organizationId, isActive: true },
    }),
  );
  if (!subject) throw notFound('Subject was not found');
  try {
    await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const created = await tx.examSubject.create({
          data: {
            organizationId: context.user.organizationId,
            examId,
            subjectId: input.subjectId,
            maxMarkCenti: input.maxMark,
            passMarkCenti: input.passMark ?? null,
            displayOrder: input.displayOrder ?? 0,
          },
        });
        await recordAuditEvent(tx, {
          organizationId: context.user.organizationId,
          branchId: exam.branchId,
          actorType: 'user',
          actorId: context.user.id,
          action: SECURITY_AUDIT_ACTIONS.examSubjectCreated,
          entityType: 'ExamSubject',
          entityId: created.id,
          details: { examId, subjectId: input.subjectId },
        });
      }),
    );
    return examDetail(context, examId);
  } catch (error) {
    handleWriteError(error, 'The exam subject could not be added');
  }
}

export async function updateExamSubject(
  context: AuthContext,
  examId: string,
  examSubjectId: string,
  input: UpdateExamSubjectInput,
): Promise<ExamDetailView> {
  requirePermission(context, 'exam.manage');
  const exam = await loadExam(context, examId);
  if (exam.status !== 'DRAFT') throw conflict('Only draft exams can be changed');
  const subject = exam.subjects.find((entry) => entry.id === examSubjectId);
  if (!subject) throw notFound('Exam subject was not found');
  const maxMark = input.maxMark ?? subject.maxMarkCenti;
  const passMark = input.passMark === undefined ? subject.passMarkCenti : input.passMark;
  if (maxMark <= 0) throw conflict('Maximum mark must be greater than zero');
  if (passMark !== null && passMark !== undefined && passMark > maxMark) {
    throw conflict('Pass mark cannot exceed the maximum mark');
  }
  try {
    await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        await tx.examSubject.update({
          where: { id: examSubjectId },
          data: {
            maxMarkCenti: input.maxMark,
            passMarkCenti: input.passMark,
            displayOrder: input.displayOrder,
          },
        });
        await recordAuditEvent(tx, {
          organizationId: context.user.organizationId,
          branchId: exam.branchId,
          actorType: 'user',
          actorId: context.user.id,
          action: SECURITY_AUDIT_ACTIONS.examSubjectUpdated,
          entityType: 'ExamSubject',
          entityId: examSubjectId,
          details: { examId },
        });
      }),
    );
    return examDetail(context, examId);
  } catch (error) {
    handleWriteError(error, 'The exam subject could not be updated');
  }
}

export async function saveExamMarks(
  context: AuthContext,
  examId: string,
  input: SaveExamMarksInput,
): Promise<ExamDetailView> {
  const exam = await loadExam(context, examId);
  if (exam.status !== 'DRAFT') {
    throw conflict('Marks can only be changed while the exam is a draft');
  }
  if (exam.isCancelled) throw conflict('A cancelled examination cannot accept marks');
  const organization = await withSqliteRetry(() =>
    prisma.organization.findUnique({
      where: { id: context.user.organizationId },
      select: { markPrecision: true },
    }),
  );
  const precisionStep = 10 ** (2 - (organization?.markPrecision ?? 2));
  const subjectById = new Map(exam.subjects.map((subject) => [subject.id, subject]));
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
    }),
  );
  const enrollmentByStudent = new Map(
    enrollments.map((enrollment) => [enrollment.studentId, enrollment]),
  );
  const existingMarks = await withSqliteRetry(() =>
    prisma.examMark.findMany({ where: { organizationId: context.user.organizationId, examId } }),
  );
  const existingByKey = new Map(
    existingMarks.map((mark) => [`${mark.examSubjectId}:${mark.studentId}`, mark]),
  );
  const registers = await withSqliteRetry(() =>
    prisma.examMarkRegister.findMany({
      where: {
        organizationId: context.user.organizationId,
        examSubjectId: { in: exam.subjects.map((subject) => subject.id) },
      },
    }),
  );
  const registerBySubject = new Map(
    registers.map((register) => [register.examSubjectId, register]),
  );
  const prepared: Array<{
    examSubjectId: string;
    studentId: string;
    enrollmentId: string;
    scoreCenti: number | null;
    examStatus: string;
    isAbsent: boolean;
    excuseId: string | null;
    remarks: string | null;
    existing?: (typeof existingMarks)[number];
  }> = [];
  for (const mark of input.marks) {
    const subject = subjectById.get(mark.examSubjectId);
    if (!subject) throw conflict('An exam subject does not belong to this exam');
    if (!(await isAssignedTeacher(context, mark.examSubjectId))) {
      throw forbidden('You are not assigned to enter marks for this examination subject');
    }
    const enrollment = enrollmentByStudent.get(mark.studentId);
    if (!enrollment) {
      throw conflict('A student is not actively enrolled in this exam section on the exam date');
    }
    if (mark.score !== null && mark.score !== undefined) {
      if (mark.score > subject.maxMarkCenti) {
        throw conflict('A mark cannot exceed the subject maximum mark');
      }
      if (mark.score % precisionStep !== 0) {
        throw conflict('The mark uses more decimal places than the organization mark precision');
      }
    }
    const examStatus =
      mark.examStatus ??
      (mark.isAbsent
        ? 'ABSENT'
        : mark.score !== null && mark.score !== undefined
          ? 'PRESENT'
          : 'NOT_ENTERED');
    if (mark.isAbsent && !['ABSENT', 'EXCUSED', 'MAKEUP_REQUIRED'].includes(examStatus)) {
      throw conflict('The absent flag conflicts with the selected examination status');
    }
    if (examStatus === 'PRESENT' && (mark.score === null || mark.score === undefined)) {
      throw conflict('A present mark requires a numeric score');
    }
    if (examStatus === 'MAKEUP_COMPLETED' && (mark.score === null || mark.score === undefined)) {
      throw conflict('A completed makeup requires a numeric score');
    }
    if (examStatus === 'NOT_ENTERED' && mark.score !== null && mark.score !== undefined) {
      throw conflict('A not-entered mark cannot carry a numeric score');
    }
    if (examStatus === 'EXCUSED') {
      if (!mark.excuseId) throw conflict('An excused mark requires an approved excuse');
      const excuse = await withSqliteRetry(() =>
        prisma.attendanceExcuse.findFirst({
          where: {
            id: mark.excuseId!,
            organizationId: context.user.organizationId,
            studentId: mark.studentId,
            status: 'APPROVED',
          },
        }),
      );
      if (!excuse || exam.examDate < excuse.dateFrom || exam.examDate > excuse.dateTo) {
        throw conflict('The approved excuse does not cover the examination date');
      }
    }
    const existing = existingByKey.get(`${mark.examSubjectId}:${mark.studentId}`);
    const register = registerBySubject.get(mark.examSubjectId);
    if (register && !['DRAFT', 'RETURNED'].includes(register.status)) {
      throw conflict('The marks register is submitted, approved, or locked');
    }
    if (existing) {
      requirePermission(context, 'exam.mark.update');
      if (mark.version !== undefined && mark.version !== existing.version) {
        throw conflict('The mark was changed by another user; reload and try again');
      }
    } else {
      requirePermission(context, 'exam.mark.create');
    }
    prepared.push({
      examSubjectId: mark.examSubjectId,
      studentId: mark.studentId,
      enrollmentId: enrollment.id,
      scoreCenti: ['PRESENT', 'MAKEUP_COMPLETED'].includes(examStatus)
        ? (mark.score ?? null)
        : null,
      examStatus,
      isAbsent: examStatus === 'ABSENT',
      excuseId: examStatus === 'EXCUSED' ? (mark.excuseId ?? null) : null,
      remarks: mark.remarks ?? null,
      existing,
    });
  }
  try {
    await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const subjectIds = [...new Set(prepared.map((mark) => mark.examSubjectId))];
        for (const subjectId of subjectIds) {
          const register = registerBySubject.get(subjectId);
          if (register) {
            if (!['DRAFT', 'RETURNED'].includes(register.status)) {
              throw conflict('The marks register is submitted, approved, or locked');
            }
            await tx.examMarkRegister.update({
              where: { id: register.id },
              data: { updatedBy: context.user.id },
            });
          } else {
            await tx.examMarkRegister.create({
              data: {
                organizationId: context.user.organizationId,
                branchId: exam.branchId,
                examId,
                examSubjectId: subjectId,
                expectedCount: enrollments.length,
                createdBy: context.user.id,
              },
            });
          }
        }
        for (const mark of prepared) {
          if (mark.existing) {
            const changed =
              mark.existing.scoreCenti !== mark.scoreCenti ||
              mark.existing.isAbsent !== mark.isAbsent ||
              mark.existing.examStatus !== mark.examStatus ||
              mark.existing.excuseId !== mark.excuseId ||
              mark.existing.remarks !== mark.remarks;
            if (!changed) continue;
            const updated = await tx.examMark.updateMany({
              where: { id: mark.existing.id, version: mark.existing.version },
              data: {
                scoreCenti: mark.scoreCenti,
                isAbsent: mark.isAbsent,
                examStatus: mark.examStatus,
                excuseId: mark.excuseId,
                remarks: mark.remarks,
                updatedBy: context.user.id,
                version: { increment: 1 },
              },
            });
            if (updated.count !== 1) {
              throw conflict('The mark was changed by another user; reload and try again');
            }
            await tx.examMarkHistory.create({
              data: {
                organizationId: context.user.organizationId,
                examMarkId: mark.existing.id,
                changeType: 'UPDATED',
                fromScoreCenti: mark.existing.scoreCenti,
                toScoreCenti: mark.scoreCenti,
                fromIsAbsent: mark.existing.isAbsent,
                toIsAbsent: mark.isAbsent,
                fromExamStatus: mark.existing.examStatus,
                toExamStatus: mark.examStatus,
                fromExcuseId: mark.existing.excuseId,
                toExcuseId: mark.excuseId,
                reason: mark.remarks,
                actorId: context.user.id,
              },
            });
          } else {
            const created = await tx.examMark.create({
              data: {
                organizationId: context.user.organizationId,
                branchId: exam.branchId,
                examId,
                examSubjectId: mark.examSubjectId,
                studentId: mark.studentId,
                enrollmentId: mark.enrollmentId,
                scoreCenti: mark.scoreCenti,
                isAbsent: mark.isAbsent,
                examStatus: mark.examStatus,
                excuseId: mark.excuseId,
                remarks: mark.remarks,
                enteredBy: context.user.id,
              },
            });
            await tx.examMarkHistory.create({
              data: {
                organizationId: context.user.organizationId,
                examMarkId: created.id,
                changeType: 'ENTERED',
                fromScoreCenti: null,
                toScoreCenti: mark.scoreCenti,
                fromIsAbsent: null,
                toIsAbsent: mark.isAbsent,
                fromExamStatus: null,
                toExamStatus: mark.examStatus,
                fromExcuseId: null,
                toExcuseId: mark.excuseId,
                reason: mark.remarks,
                actorId: context.user.id,
              },
            });
          }
        }
        for (const subjectId of subjectIds) {
          const enteredCount = await tx.examMark.count({
            where: {
              organizationId: context.user.organizationId,
              examId,
              examSubjectId: subjectId,
              examStatus: { not: 'NOT_ENTERED' },
            },
          });
          const register = await tx.examMarkRegister.findFirst({
            where: { organizationId: context.user.organizationId, examSubjectId: subjectId },
          });
          if (register) {
            await tx.examMarkRegister.update({
              where: { id: register.id },
              data: { expectedCount: enrollments.length, enteredCount, updatedBy: context.user.id },
            });
          }
        }
        await recordAuditEvent(tx, {
          organizationId: context.user.organizationId,
          branchId: exam.branchId,
          actorType: 'user',
          actorId: context.user.id,
          action: prepared.some((mark) => mark.existing)
            ? SECURITY_AUDIT_ACTIONS.examMarkUpdated
            : SECURITY_AUDIT_ACTIONS.examMarkEntered,
          entityType: 'Exam',
          entityId: examId,
          details: { marks: prepared.length },
        });
      }),
    );
    return examDetail(context, examId);
  } catch (error) {
    handleWriteError(error, 'The exam marks could not be saved');
  }
}

export async function publishExam(context: AuthContext, examId: string): Promise<ExamDetailView> {
  requirePermission(context, 'exam.publish');
  const exam = await loadExam(context, examId);
  if (exam.status !== 'DRAFT') throw conflict('Only a draft exam can be published');
  await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const updated = await tx.exam.updateMany({
        where: { id: examId, organizationId: context.user.organizationId, status: 'DRAFT' },
        data: {
          status: 'PUBLISHED',
          publishedBy: context.user.id,
          publishedAt: new Date(),
          version: { increment: 1 },
        },
      });
      if (updated.count !== 1) throw conflict('Only a draft exam can be published');
      await tx.examMarkRegister.updateMany({
        where: { organizationId: context.user.organizationId, examId },
        data: {
          status: 'LOCKED',
          lockedBy: context.user.id,
          lockedAt: new Date(),
          version: { increment: 1 },
        },
      });
      await tx.examStatusHistory.create({
        data: {
          organizationId: context.user.organizationId,
          examId,
          fromStatus: 'DRAFT',
          toStatus: 'PUBLISHED',
          actorId: context.user.id,
        },
      });
      await recordAuditEvent(tx, {
        organizationId: context.user.organizationId,
        branchId: exam.branchId,
        actorType: 'user',
        actorId: context.user.id,
        action: SECURITY_AUDIT_ACTIONS.examPublished,
        entityType: 'Exam',
        entityId: examId,
      });
    }),
  );
  return examDetail(context, examId);
}

export async function closeExam(context: AuthContext, examId: string): Promise<ExamDetailView> {
  requirePermission(context, 'exam.publish');
  const exam = await loadExam(context, examId);
  if (exam.status !== 'PUBLISHED') throw conflict('Only a published exam can be closed');
  await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const updated = await tx.exam.updateMany({
        where: { id: examId, organizationId: context.user.organizationId, status: 'PUBLISHED' },
        data: {
          status: 'CLOSED',
          closedBy: context.user.id,
          closedAt: new Date(),
          version: { increment: 1 },
        },
      });
      if (updated.count !== 1) throw conflict('Only a published exam can be closed');
      await tx.examStatusHistory.create({
        data: {
          organizationId: context.user.organizationId,
          examId,
          fromStatus: 'PUBLISHED',
          toStatus: 'CLOSED',
          actorId: context.user.id,
        },
      });
      await recordAuditEvent(tx, {
        organizationId: context.user.organizationId,
        branchId: exam.branchId,
        actorType: 'user',
        actorId: context.user.id,
        action: SECURITY_AUDIT_ACTIONS.examClosed,
        entityType: 'Exam',
        entityId: examId,
      });
    }),
  );
  return examDetail(context, examId);
}

export async function reopenExam(
  context: AuthContext,
  examId: string,
  reason: string,
): Promise<ExamDetailView> {
  requirePermission(context, 'exam.correction');
  const exam = await loadExam(context, examId);
  if (exam.status !== 'PUBLISHED' && exam.status !== 'CLOSED') {
    throw conflict('Only a published or closed exam can be reopened');
  }
  await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const updated = await tx.exam.updateMany({
        where: {
          id: examId,
          organizationId: context.user.organizationId,
          status: { in: ['PUBLISHED', 'CLOSED'] },
        },
        data: { status: 'DRAFT', reopenReason: reason, version: { increment: 1 } },
      });
      if (updated.count !== 1) {
        throw conflict('Only a published or closed exam can be reopened');
      }
      await tx.examMarkRegister.updateMany({
        where: { organizationId: context.user.organizationId, examId },
        data: {
          status: 'DRAFT',
          reviewReason: reason,
          updatedBy: context.user.id,
          version: { increment: 1 },
        },
      });
      await tx.examStatusHistory.create({
        data: {
          organizationId: context.user.organizationId,
          examId,
          fromStatus: exam.status,
          toStatus: 'DRAFT',
          reason,
          actorId: context.user.id,
        },
      });
      await recordAuditEvent(tx, {
        organizationId: context.user.organizationId,
        branchId: exam.branchId,
        actorType: 'user',
        actorId: context.user.id,
        action: SECURITY_AUDIT_ACTIONS.examReopened,
        entityType: 'Exam',
        entityId: examId,
        details: { reason },
      });
    }),
  );
  return examDetail(context, examId);
}

export async function getExamResults(
  context: AuthContext,
  examId: string,
): Promise<ExamResultsView> {
  requirePermission(context, 'exam.report.view');
  const exam = await examDetail(context, examId);
  const bands = exam.gradingBands;
  const markByKey = new Map(
    exam.marks.map((mark) => [`${mark.examSubjectId}:${mark.studentId}`, mark]),
  );
  const results: ExamStudentResult[] = exam.students.map((student) => {
    const subjects: ExamSubjectResult[] = exam.subjects.map((subject) => {
      const mark = markByKey.get(`${subject.id}:${student.studentId}`);
      const examStatus =
        mark?.examStatus ??
        (mark?.isAbsent
          ? 'ABSENT'
          : mark?.scoreCenti !== null && mark?.scoreCenti !== undefined
            ? 'PRESENT'
            : 'NOT_ENTERED');
      const isAbsent = examStatus === 'ABSENT';
      const isExcused = examStatus === 'EXCUSED';
      const isMissing =
        !mark ||
        examStatus === 'NOT_ENTERED' ||
        examStatus === 'MAKEUP_REQUIRED' ||
        (mark.scoreCenti === null && !isAbsent && !isExcused);
      const percentageBasisPoints =
        mark && mark.scoreCenti !== null ? percentage(mark.scoreCenti, subject.maxMarkCenti) : null;
      const grade = gradeFor(percentageBasisPoints, bands);
      return {
        examSubjectId: subject.id,
        subjectCode: subject.code,
        subjectNameEn: subject.nameEn,
        subjectNameAr: subject.nameAr,
        scoreCenti: mark?.scoreCenti ?? null,
        maxMarkCenti: subject.maxMarkCenti,
        passMarkCenti: subject.passMarkCenti,
        examStatus,
        isAbsent,
        isExcused,
        isMissing,
        percentageBasisPoints,
        gradeLabelEn: grade.labelEn,
        gradeLabelAr: grade.labelAr,
        belowConfiguredPassMark:
          subject.passMarkCenti !== null &&
          mark?.scoreCenti !== null &&
          mark?.scoreCenti !== undefined &&
          mark.scoreCenti < subject.passMarkCenti,
      };
    });
    const entered = subjects.filter(
      (subject) => !subject.isMissing && !subject.isAbsent && !subject.isExcused,
    );
    const totalScoreCenti = entered.reduce((sum, subject) => sum + (subject.scoreCenti ?? 0), 0);
    const totalMaxCenti = entered.reduce((sum, subject) => sum + subject.maxMarkCenti, 0);
    const overallPercentage = totalMaxCenti > 0 ? percentage(totalScoreCenti, totalMaxCenti) : null;
    const overallGrade = gradeFor(overallPercentage, bands);
    return {
      studentId: student.studentId,
      studentNumber: student.studentNumber,
      nameEn: student.nameEn,
      nameAr: student.nameAr,
      subjects,
      enteredSubjectCount: entered.length,
      missingSubjectCount: subjects.filter((subject) => subject.isMissing).length,
      totalScoreCenti,
      totalMaxCenti,
      percentageBasisPoints: overallPercentage,
      gradeLabelEn: overallGrade.labelEn,
      gradeLabelAr: overallGrade.labelAr,
    };
  });
  return { exam, results };
}
