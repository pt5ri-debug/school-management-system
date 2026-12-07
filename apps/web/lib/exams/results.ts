import 'server-only';
import { prisma } from '../db';
import { recordAuditEvent } from '../audit';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import { SECURITY_AUDIT_ACTIONS } from '../security/constants';
import type { AuthContext } from '../security/session';
import { listLinkedStudents } from '../attendance/visibility';
import { listMarkRegisters } from './workflow';
import { listExamSchedules } from './management';
import type { calculateResultBatchSchema, resultBatchActionSchema } from './schemas';
import type { z } from 'zod';
import {
  assertExamBranch,
  conflict,
  forbidden,
  getSectionContext,
  handleWriteError,
  notFound,
  requirePermission,
} from './shared';

type CalculateResultBatchInput = z.infer<typeof calculateResultBatchSchema>;
type ResultBatchAction = z.infer<typeof resultBatchActionSchema>;

export interface ResultSubjectView {
  subjectId: string;
  subjectCode: string;
  subjectNameEn: string;
  subjectNameAr: string;
  totalScoreCenti: number;
  totalMaxCenti: number;
  weightedPercentageBasisPoints: number | null;
  gradeLabelEn: string | null;
  gradeLabelAr: string | null;
  isPass: boolean | null;
  missingComponentCount: number;
  absentComponentCount: number;
}

export interface ResultStudentView {
  studentId: string;
  studentNumber: string;
  nameEn: string;
  nameAr: string;
  totalScoreCenti: number;
  totalMaxCenti: number;
  percentageBasisPoints: number | null;
  gradeLabelEn: string | null;
  gradeLabelAr: string | null;
  isPass: boolean | null;
  missingComponentCount: number;
  absentComponentCount: number;
  subjects: ResultSubjectView[];
}

export interface ResultBatchView {
  id: string;
  branchId: string;
  academicYearId: string;
  termId: string | null;
  sectionId: string;
  examPeriodId: string | null;
  gradingScaleId: string | null;
  code: string;
  nameEn: string;
  nameAr: string;
  status: string;
  version: number;
  subjectWeighting: string;
  calculatedAt: Date | null;
  approvedAt: Date | null;
  publishedAt: Date | null;
  lockedAt: Date | null;
  revokedAt: Date | null;
  reason: string | null;
  supersedesBatchId: string | null;
  supersededByBatchId: string | null;
  students: ResultStudentView[];
}

function pct(score: number, max: number): number {
  if (max <= 0) return 0;
  return Math.round((score * 10000) / max);
}

function gradeFor(
  percentageBasisPoints: number | null,
  bands: Array<{
    labelEn: string;
    labelAr: string;
    minBasisPoints: number;
    maxBasisPoints: number;
  }>,
): { labelEn: string | null; labelAr: string | null } {
  if (percentageBasisPoints === null) return { labelEn: null, labelAr: null };
  const band = bands.find(
    (entry) =>
      percentageBasisPoints >= entry.minBasisPoints &&
      percentageBasisPoints <= entry.maxBasisPoints,
  );
  return band ? { labelEn: band.labelEn, labelAr: band.labelAr } : { labelEn: null, labelAr: null };
}

async function batchView(
  batch: {
    id: string;
    branchId: string;
    academicYearId: string;
    termId: string | null;
    sectionId: string;
    examPeriodId: string | null;
    gradingScaleId: string | null;
    code: string;
    nameEn: string;
    nameAr: string;
    status: string;
    version: number;
    subjectWeighting: string;
    calculatedAt: Date | null;
    approvedAt: Date | null;
    publishedAt: Date | null;
    lockedAt: Date | null;
    revokedAt: Date | null;
    reason: string | null;
    supersedesBatchId: string | null;
    supersededByBatchId: string | null;
  },
  filterStudentId?: string,
): Promise<ResultBatchView> {
  const students = await withSqliteRetry(() =>
    prisma.resultBatchStudent.findMany({
      where: {
        batchId: batch.id,
        ...(filterStudentId ? { studentId: filterStudentId } : {}),
      },
      orderBy: { studentId: 'asc' },
    }),
  );
  const subjects = await withSqliteRetry(() =>
    prisma.resultBatchSubject.findMany({ where: { batchId: batch.id } }),
  );
  const studentIds = students.map((student) => student.studentId);
  const subjectIds = [...new Set(subjects.map((subject) => subject.subjectId))];
  const studentRows = studentIds.length
    ? await withSqliteRetry(() =>
        prisma.student.findMany({
          where: { id: { in: studentIds } },
          include: { personProfile: true },
        }),
      )
    : [];
  const subjectRows = subjectIds.length
    ? await withSqliteRetry(() => prisma.subject.findMany({ where: { id: { in: subjectIds } } }))
    : [];
  const studentById = new Map(studentRows.map((student) => [student.id, student]));
  const subjectById = new Map(subjectRows.map((subject) => [subject.id, subject]));
  return {
    ...batch,
    students: students.map((student) => {
      const row = studentById.get(student.studentId);
      return {
        studentId: student.studentId,
        studentNumber: row?.studentNumber ?? '',
        nameEn: row?.personProfile.nameEn ?? '',
        nameAr: row?.personProfile.nameAr ?? row?.personProfile.nameEn ?? '',
        totalScoreCenti: student.totalScoreCenti,
        totalMaxCenti: student.totalMaxCenti,
        percentageBasisPoints: student.percentageBasisPoints,
        gradeLabelEn: student.gradeLabelEn,
        gradeLabelAr: student.gradeLabelAr,
        isPass: student.isPass,
        missingComponentCount: student.missingComponentCount,
        absentComponentCount: student.absentComponentCount,
        subjects: subjects
          .filter((subject) => subject.studentId === student.studentId)
          .map((subject) => {
            const definition = subjectById.get(subject.subjectId);
            return {
              subjectId: subject.subjectId,
              subjectCode: definition?.code ?? '',
              subjectNameEn: definition?.nameEn ?? '',
              subjectNameAr: definition?.nameAr ?? '',
              totalScoreCenti: subject.totalScoreCenti,
              totalMaxCenti: subject.totalMaxCenti,
              weightedPercentageBasisPoints: subject.weightedPercentageBasisPoints,
              gradeLabelEn: subject.gradeLabelEn,
              gradeLabelAr: subject.gradeLabelAr,
              isPass: subject.isPass,
              missingComponentCount: subject.missingComponentCount,
              absentComponentCount: subject.absentComponentCount,
            };
          }),
      };
    }),
  };
}

export async function listResultBatches(
  context: AuthContext,
  query: {
    branchId?: string;
    academicYearId?: string;
    termId?: string;
    sectionId?: string;
    status?: string;
  } = {},
): Promise<ResultBatchView[]> {
  requirePermission(context, 'exam.result.view');
  const batches = await withSqliteRetry(() =>
    prisma.resultBatch.findMany({
      where: {
        organizationId: context.user.organizationId,
        ...(context.allBranches ? {} : { branchId: { in: [...context.branchIds] } }),
        ...(query.branchId ? { branchId: query.branchId } : {}),
        ...(query.academicYearId ? { academicYearId: query.academicYearId } : {}),
        ...(query.termId ? { termId: query.termId } : {}),
        ...(query.sectionId ? { sectionId: query.sectionId } : {}),
        ...(query.status ? { status: query.status } : {}),
      },
      orderBy: { createdAt: 'desc' },
    }),
  );
  return Promise.all(batches.map((batch) => batchView(batch)));
}

export async function getResultBatch(
  context: AuthContext,
  batchId: string,
): Promise<ResultBatchView> {
  requirePermission(context, 'exam.result.view');
  const batch = await withSqliteRetry(() =>
    prisma.resultBatch.findFirst({
      where: { id: batchId, organizationId: context.user.organizationId },
    }),
  );
  if (!batch) throw notFound('Result batch was not found');
  await assertExamBranch(context, batch.branchId);
  return batchView(batch);
}

export async function calculateResultBatch(
  context: AuthContext,
  input: CalculateResultBatchInput,
): Promise<ResultBatchView> {
  requirePermission(context, 'exam.result.calculate');
  const section = await getSectionContext(context, input.sectionId);
  if (section.academicYearId !== input.academicYearId) {
    throw conflict('The section does not belong to the academic year');
  }
  const termId = input.termId;
  if (termId) {
    const term = await withSqliteRetry(() =>
      prisma.academicTerm.findFirst({
        where: {
          id: termId,
          organizationId: context.user.organizationId,
          academicYearId: input.academicYearId,
        },
      }),
    );
    if (!term) throw conflict('The academic term does not belong to the academic year');
  }
  const examPeriodId = input.examPeriodId;
  if (examPeriodId) {
    const period = await withSqliteRetry(() =>
      prisma.examPeriod.findFirst({
        where: {
          id: examPeriodId,
          organizationId: context.user.organizationId,
          branchId: section.branchId,
          academicYearId: input.academicYearId,
        },
      }),
    );
    if (!period) throw conflict('The examination period does not belong to this section');
  }
  const existing = await withSqliteRetry(() =>
    prisma.resultBatch.findFirst({
      where: {
        organizationId: context.user.organizationId,
        sectionId: input.sectionId,
        academicYearId: input.academicYearId,
        termId: input.termId ?? null,
        code: input.code,
      },
    }),
  );
  if (existing) throw conflict('A result batch with this code already exists in this scope');
  const supersedesBatchId = input.supersedesBatchId;
  if (supersedesBatchId) {
    requirePermission(context, 'exam.result.revoke');
    if (!input.reason) throw conflict('A supersession reason is required');
    const old = await withSqliteRetry(() =>
      prisma.resultBatch.findFirst({
        where: {
          id: supersedesBatchId,
          organizationId: context.user.organizationId,
          sectionId: input.sectionId,
          academicYearId: input.academicYearId,
        },
      }),
    );
    if (!old) throw notFound('The result batch being superseded was not found');
    if (!['APPROVED', 'PUBLISHED', 'LOCKED'].includes(old.status)) {
      throw conflict('Only an approved or published result batch can be superseded');
    }
  }
  const exams = await withSqliteRetry(() =>
    prisma.exam.findMany({
      where: {
        organizationId: context.user.organizationId,
        branchId: section.branchId,
        sectionId: input.sectionId,
        academicYearId: input.academicYearId,
        ...(input.termId ? { termId: input.termId } : {}),
        ...(input.examPeriodId ? { periodId: input.examPeriodId } : {}),
        isCancelled: false,
        isMakeup: false,
        status: { in: ['PUBLISHED', 'CLOSED'] },
      },
    }),
  );
  if (exams.length === 0) throw conflict('No published examinations match this result batch');
  const examSubjects = await withSqliteRetry(() =>
    prisma.examSubject.findMany({
      where: {
        organizationId: context.user.organizationId,
        examId: { in: exams.map((exam) => exam.id) },
      },
      include: { subject: true },
    }),
  );
  const registers = await withSqliteRetry(() =>
    prisma.examMarkRegister.findMany({
      where: {
        organizationId: context.user.organizationId,
        examSubjectId: { in: examSubjects.map((subject) => subject.id) },
      },
    }),
  );
  const registerBySubject = new Map(
    registers.map((register) => [register.examSubjectId, register]),
  );
  for (const subject of examSubjects) {
    const register = registerBySubject.get(subject.id);
    if (!register || !['APPROVED', 'LOCKED'].includes(register.status)) {
      throw conflict('All marks registers must be approved or locked before result calculation');
    }
  }
  const enrollments = await withSqliteRetry(() =>
    prisma.studentEnrollment.findMany({
      where: {
        organizationId: context.user.organizationId,
        branchId: section.branchId,
        sectionId: input.sectionId,
        academicYearId: input.academicYearId,
        status: { in: ['ACTIVE', 'COMPLETED', 'TRANSFERRED', 'WITHDRAWN'] },
      },
      include: { student: { include: { personProfile: true } } },
      orderBy: { student: { studentNumber: 'asc' } },
    }),
  );
  if (enrollments.length === 0) throw conflict('No enrolled students were found for this section');
  const marks = await withSqliteRetry(() =>
    prisma.examMark.findMany({
      where: {
        organizationId: context.user.organizationId,
        examId: { in: exams.map((exam) => exam.id) },
        examSubjectId: { in: examSubjects.map((subject) => subject.id) },
      },
    }),
  );
  const makeups = await withSqliteRetry(() =>
    prisma.examMakeup.findMany({
      where: {
        organizationId: context.user.organizationId,
        originalMarkId: { in: marks.map((mark) => mark.id) },
        status: 'COMPLETED',
        includeInResult: true,
      },
    }),
  );
  const makeupMarkIds = makeups.map((makeup) => makeup.makeupMarkId).filter(Boolean) as string[];
  const makeupMarks = makeupMarkIds.length
    ? await withSqliteRetry(() =>
        prisma.examMark.findMany({
          where: { organizationId: context.user.organizationId, id: { in: makeupMarkIds } },
        }),
      )
    : [];
  const makeupMarkById = new Map(makeupMarks.map((mark) => [mark.id, mark]));
  const makeupByOriginalMark = new Map(makeups.map((makeup) => [makeup.originalMarkId, makeup]));
  const markByKey = new Map(marks.map((mark) => [`${mark.examSubjectId}:${mark.studentId}`, mark]));
  const gradingScaleId =
    input.gradingScaleId ?? exams.find((exam) => exam.gradingScaleId)?.gradingScaleId ?? null;
  const bands = gradingScaleId
    ? await withSqliteRetry(() =>
        prisma.gradingScaleBand.findMany({
          where: { organizationId: context.user.organizationId, gradingScaleId },
          orderBy: [{ displayOrder: 'asc' }, { minBasisPoints: 'asc' }],
        }),
      )
    : [];
  const subjectGroups = new Map<string, typeof examSubjects>();
  for (const subject of examSubjects) {
    const group = subjectGroups.get(subject.subjectId) ?? [];
    group.push(subject);
    subjectGroups.set(subject.subjectId, group);
  }
  const subjectRows: Array<{
    studentId: string;
    subjectId: string;
    totalScoreCenti: number;
    totalMaxCenti: number;
    weightedPercentageBasisPoints: number | null;
    gradeLabelEn: string | null;
    gradeLabelAr: string | null;
    isPass: boolean | null;
    missingComponentCount: number;
    absentComponentCount: number;
    calculationJson: string;
  }> = [];
  const studentRows: Array<{
    studentId: string;
    totalScoreCenti: number;
    totalMaxCenti: number;
    percentageBasisPoints: number | null;
    gradeLabelEn: string | null;
    gradeLabelAr: string | null;
    isPass: boolean | null;
    missingComponentCount: number;
    absentComponentCount: number;
    calculationJson: string;
  }> = [];
  for (const enrollment of enrollments) {
    const studentId = enrollment.studentId;
    const subjectResults: Array<{
      subjectId: string;
      totalScoreCenti: number;
      totalMaxCenti: number;
      percentageBasisPoints: number | null;
      isPass: boolean | null;
      missingComponentCount: number;
      absentComponentCount: number;
      gradeLabelEn: string | null;
      gradeLabelAr: string | null;
      calculationJson: string;
    }> = [];
    for (const [subjectId, components] of subjectGroups) {
      let totalScoreCenti = 0;
      let totalMaxCenti = 0;
      let missing = 0;
      let absent = 0;
      let hasWeight = false;
      let weightSum = 0;
      let weightedNumerator = 0;
      let passFailure = false;
      let passEvaluated = false;
      let unresolved = false;
      const componentJson: Array<Record<string, unknown>> = [];
      for (const component of components) {
        const original = markByKey.get(`${component.id}:${studentId}`);
        const makeup = original ? makeupByOriginalMark.get(original.id) : undefined;
        const usedMark = makeup?.makeupMarkId ? makeupMarkById.get(makeup.makeupMarkId) : original;
        const status = usedMark?.examStatus ?? 'NOT_ENTERED';
        const isMissing =
          !usedMark ||
          status === 'NOT_ENTERED' ||
          status === 'MAKEUP_REQUIRED' ||
          (usedMark.scoreCenti === null && status !== 'ABSENT' && status !== 'EXCUSED');
        const isAbsent = status === 'ABSENT' || status === 'EXCUSED';
        if (isMissing) missing += 1;
        if (isAbsent) absent += 1;
        if (isMissing || isAbsent) unresolved = true;
        if (usedMark?.scoreCenti !== null && usedMark?.scoreCenti !== undefined) {
          totalScoreCenti += usedMark.scoreCenti;
          totalMaxCenti += component.maxMarkCenti;
          if (component.weightBasisPoints !== null) {
            hasWeight = true;
            weightSum += component.weightBasisPoints;
            weightedNumerator +=
              pct(usedMark.scoreCenti, component.maxMarkCenti) * component.weightBasisPoints;
          }
          if (component.passMarkCenti !== null) {
            passEvaluated = true;
            if (usedMark.scoreCenti < component.passMarkCenti) passFailure = true;
          }
        }
        componentJson.push({
          examSubjectId: component.id,
          subjectId: component.subjectId,
          examId: component.examId,
          scoreCenti: usedMark?.scoreCenti ?? null,
          maxMarkCenti: component.maxMarkCenti,
          weightBasisPoints: component.weightBasisPoints,
          status,
          usedMakeup: Boolean(makeup?.makeupMarkId),
          originalStatus: original?.examStatus ?? null,
        });
      }
      if (hasWeight && weightSum !== 10000) {
        throw conflict('Assessment weights must sum to 10000 basis points for each subject');
      }
      const percentageBasisPoints =
        totalMaxCenti > 0
          ? hasWeight
            ? Math.round(weightedNumerator / weightSum)
            : pct(totalScoreCenti, totalMaxCenti)
          : null;
      const grade = gradeFor(percentageBasisPoints, bands);
      const isPass = unresolved || !passEvaluated ? null : !passFailure;
      subjectResults.push({
        subjectId,
        totalScoreCenti,
        totalMaxCenti,
        percentageBasisPoints,
        isPass,
        missingComponentCount: missing,
        absentComponentCount: absent,
        gradeLabelEn: grade.labelEn,
        gradeLabelAr: grade.labelAr,
        calculationJson: JSON.stringify({
          components: componentJson,
          weightSum,
          percentageBasisPoints,
        }),
      });
      subjectRows.push({
        studentId,
        subjectId,
        totalScoreCenti,
        totalMaxCenti,
        weightedPercentageBasisPoints: percentageBasisPoints,
        gradeLabelEn: grade.labelEn,
        gradeLabelAr: grade.labelAr,
        isPass,
        missingComponentCount: missing,
        absentComponentCount: absent,
        calculationJson: JSON.stringify({ components: componentJson, weightSum }),
      });
    }
    const evaluated = subjectResults.filter((subject) => subject.percentageBasisPoints !== null);
    const percentageBasisPoints =
      evaluated.length === 0
        ? null
        : input.subjectWeighting === 'SCORE'
          ? pct(
              evaluated.reduce((sum, subject) => sum + subject.totalScoreCenti, 0),
              evaluated.reduce((sum, subject) => sum + subject.totalMaxCenti, 0),
            )
          : Math.round(
              evaluated.reduce((sum, subject) => sum + (subject.percentageBasisPoints ?? 0), 0) /
                evaluated.length,
            );
    const grade = gradeFor(percentageBasisPoints, bands);
    const passValues = subjectResults
      .map((subject) => subject.isPass)
      .filter((value) => value !== null);
    const isPass = passValues.length === 0 ? null : passValues.every(Boolean);
    studentRows.push({
      studentId,
      totalScoreCenti: subjectResults.reduce((sum, subject) => sum + subject.totalScoreCenti, 0),
      totalMaxCenti: subjectResults.reduce((sum, subject) => sum + subject.totalMaxCenti, 0),
      percentageBasisPoints,
      gradeLabelEn: grade.labelEn,
      gradeLabelAr: grade.labelAr,
      isPass,
      missingComponentCount: subjectResults.reduce(
        (sum, subject) => sum + subject.missingComponentCount,
        0,
      ),
      absentComponentCount: subjectResults.reduce(
        (sum, subject) => sum + subject.absentComponentCount,
        0,
      ),
      calculationJson: JSON.stringify({
        subjectWeighting: input.subjectWeighting ?? 'EQUAL',
        subjects: subjectResults.map((subject) => ({
          subjectId: subject.subjectId,
          percentageBasisPoints: subject.percentageBasisPoints,
          isPass: subject.isPass,
        })),
      }),
    });
  }
  try {
    const batch = await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const created = await tx.resultBatch.create({
          data: {
            organizationId: context.user.organizationId,
            branchId: section.branchId,
            academicYearId: input.academicYearId,
            termId: input.termId ?? null,
            sectionId: input.sectionId,
            examPeriodId: input.examPeriodId ?? null,
            gradingScaleId,
            code: input.code,
            nameEn: input.nameEn,
            nameAr: input.nameAr,
            status: 'CALCULATED',
            subjectWeighting: input.subjectWeighting ?? 'EQUAL',
            calculatedBy: context.user.id,
            calculatedAt: new Date(),
            supersedesBatchId: input.supersedesBatchId ?? null,
            createdBy: context.user.id,
          },
        });
        await tx.resultBatchStudent.createMany({
          data: studentRows.map((row) => ({
            organizationId: context.user.organizationId,
            batchId: created.id,
            ...row,
          })),
        });
        await tx.resultBatchSubject.createMany({
          data: subjectRows.map((row) => ({
            organizationId: context.user.organizationId,
            batchId: created.id,
            ...row,
          })),
        });
        if (input.supersedesBatchId) {
          await tx.resultBatch.update({
            where: { id: input.supersedesBatchId },
            data: {
              status: 'SUPERSEDED',
              supersededByBatchId: created.id,
              reason: input.reason,
              version: { increment: 1 },
            },
          });
        }
        await recordAuditEvent(tx, {
          organizationId: context.user.organizationId,
          branchId: section.branchId,
          actorType: 'user',
          actorId: context.user.id,
          action: SECURITY_AUDIT_ACTIONS.examResultCalculated,
          entityType: 'ResultBatch',
          entityId: created.id,
          details: { code: created.code, supersedesBatchId: input.supersedesBatchId ?? null },
        });
        return created;
      }),
    );
    return batchView(batch);
  } catch (error) {
    handleWriteError(error, 'The result batch could not be calculated');
  }
}

export async function transitionResultBatch(
  context: AuthContext,
  batchId: string,
  input: ResultBatchAction,
): Promise<ResultBatchView> {
  const batch = await withSqliteRetry(() =>
    prisma.resultBatch.findFirst({
      where: { id: batchId, organizationId: context.user.organizationId },
    }),
  );
  if (!batch) throw notFound('Result batch was not found');
  await assertExamBranch(context, batch.branchId);
  if (input.version !== undefined && input.version !== batch.version) {
    throw conflict('The result batch was changed by another user; reload and try again');
  }
  let data: Record<string, unknown> = {};
  if (input.action === 'APPROVE') {
    requirePermission(context, 'exam.result.approve');
    if (batch.status !== 'CALCULATED') throw conflict('Only a calculated batch can be approved');
    if (
      batch.calculatedBy === context.user.id &&
      !hasPermission(context, 'exam.result.self_approve')
    ) {
      throw forbidden('You cannot approve a result batch you calculated');
    }
    data = {
      status: 'APPROVED',
      approvedBy: context.user.id,
      approvedAt: new Date(),
      updatedBy: context.user.id,
      version: { increment: 1 },
    };
  } else if (input.action === 'PUBLISH') {
    requirePermission(context, 'exam.result.publish');
    if (batch.status !== 'APPROVED') throw conflict('Only an approved batch can be published');
    data = {
      status: 'PUBLISHED',
      publishedBy: context.user.id,
      publishedAt: new Date(),
      updatedBy: context.user.id,
      version: { increment: 1 },
    };
  } else if (input.action === 'LOCK') {
    requirePermission(context, 'exam.result.publish');
    if (batch.status !== 'PUBLISHED') throw conflict('Only a published batch can be locked');
    data = {
      status: 'LOCKED',
      lockedBy: context.user.id,
      lockedAt: new Date(),
      updatedBy: context.user.id,
      version: { increment: 1 },
    };
  } else {
    requirePermission(context, 'exam.result.revoke');
    if (!['APPROVED', 'PUBLISHED', 'LOCKED'].includes(batch.status)) {
      throw conflict('Only an approved, published, or locked batch can be revoked');
    }
    data = {
      status: 'REVOKED',
      revokedBy: context.user.id,
      revokedAt: new Date(),
      reason: input.reason,
      updatedBy: context.user.id,
      version: { increment: 1 },
    };
  }
  try {
    const updated = await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const result = await tx.resultBatch.updateMany({
          where: { id: batchId, version: batch.version },
          data,
        });
        if (result.count !== 1) {
          throw conflict('The result batch was changed by another user; reload and try again');
        }
        await recordAuditEvent(tx, {
          organizationId: context.user.organizationId,
          branchId: batch.branchId,
          actorType: 'user',
          actorId: context.user.id,
          action:
            input.action === 'APPROVE'
              ? SECURITY_AUDIT_ACTIONS.examResultApproved
              : input.action === 'PUBLISH'
                ? SECURITY_AUDIT_ACTIONS.examResultPublished
                : input.action === 'LOCK'
                  ? SECURITY_AUDIT_ACTIONS.examResultLocked
                  : SECURITY_AUDIT_ACTIONS.examResultRevoked,
          entityType: 'ResultBatch',
          entityId: batchId,
          details: { from: batch.status, to: String(data.status), reason: input.reason ?? null },
        });
        return tx.resultBatch.findFirstOrThrow({ where: { id: batchId } });
      }),
    );
    return batchView(updated);
  } catch (error) {
    handleWriteError(error, 'The result batch could not be updated');
  }
}

export async function getStudentResultHistory(
  context: AuthContext,
  studentId: string,
): Promise<ResultBatchView[]> {
  requirePermission(context, 'exam.result.view');
  const student = await withSqliteRetry(() =>
    prisma.student.findFirst({
      where: { id: studentId, organizationId: context.user.organizationId },
    }),
  );
  if (!student) throw notFound('Student was not found');
  await assertExamBranch(context, student.branchId);
  const rows = await withSqliteRetry(() =>
    prisma.resultBatchStudent.findMany({
      where: { organizationId: context.user.organizationId, studentId },
      orderBy: { createdAt: 'desc' },
    }),
  );
  const batches = rows.length
    ? await withSqliteRetry(() =>
        prisma.resultBatch.findMany({
          where: {
            organizationId: context.user.organizationId,
            id: { in: rows.map((row) => row.batchId) },
            status: { in: ['PUBLISHED', 'LOCKED'] },
          },
          orderBy: { createdAt: 'desc' },
        }),
      )
    : [];
  return Promise.all(batches.map((batch) => batchView(batch, studentId)));
}

export async function getMyStudentResults(
  context: AuthContext,
  studentId: string,
): Promise<ResultBatchView[]> {
  const linked = await listLinkedStudents(context);
  if (!linked.some((student) => student.studentId === studentId)) {
    throw notFound('Student was not found');
  }
  const rows = await withSqliteRetry(() =>
    prisma.resultBatchStudent.findMany({
      where: { organizationId: context.user.organizationId, studentId },
      orderBy: { createdAt: 'desc' },
    }),
  );
  const batches = rows.length
    ? await withSqliteRetry(() =>
        prisma.resultBatch.findMany({
          where: {
            organizationId: context.user.organizationId,
            id: { in: rows.map((row) => row.batchId) },
            status: { in: ['PUBLISHED', 'LOCKED'] },
          },
          orderBy: { createdAt: 'desc' },
        }),
      )
    : [];
  return Promise.all(batches.map((batch) => batchView(batch, studentId)));
}

export interface ExaminationReport {
  type: string;
  rows: Array<Record<string, unknown>>;
  summary: Record<string, unknown>;
}

export async function getExaminationReport(
  context: AuthContext,
  query: {
    type: string;
    branchId?: string;
    academicYearId?: string;
    termId?: string;
    sectionId?: string;
    examId?: string;
    subjectId?: string;
    examPeriodId?: string;
    studentId?: string;
  },
): Promise<ExaminationReport> {
  requirePermission(context, 'exam.report.view');
  if (query.type === 'MISSING_MARKS') {
    requirePermission(context, 'exam.view');
    const registers = await listMarkRegisters(context, {
      branchId: query.branchId,
      examId: query.examId,
    });
    const rows = registers
      .filter((register) => register.enteredCount < register.expectedCount)
      .map((register) => ({
        registerId: register.id,
        examCode: register.examCode,
        subjectCode: register.subjectCode,
        section: register.sectionNameEn,
        expected: register.expectedCount,
        entered: register.enteredCount,
        missing: register.expectedCount - register.enteredCount,
        status: register.status,
      }));
    return { type: query.type, rows, summary: { count: rows.length } };
  }
  if (query.type === 'ABSENCE_MAKEUP') {
    const marks = await withSqliteRetry(() =>
      prisma.examMark.findMany({
        where: {
          organizationId: context.user.organizationId,
          examStatus: { in: ['ABSENT', 'EXCUSED', 'MAKEUP_REQUIRED', 'MAKEUP_COMPLETED'] },
          ...(query.examId ? { examId: query.examId } : {}),
          ...(query.branchId ? { branchId: query.branchId } : {}),
          ...(query.studentId ? { studentId: query.studentId } : {}),
        },
        orderBy: { createdAt: 'desc' },
      }),
    );
    const rows = await Promise.all(
      marks.map(async (mark) => {
        const student = await withSqliteRetry(() =>
          prisma.student.findFirst({
            where: { id: mark.studentId },
            include: { personProfile: true },
          }),
        );
        return {
          markId: mark.id,
          studentNumber: student?.studentNumber ?? '',
          studentName: student?.personProfile.nameEn ?? '',
          examId: mark.examId,
          status: mark.examStatus,
          scoreCenti: mark.scoreCenti,
        };
      }),
    );
    return { type: query.type, rows, summary: { count: rows.length } };
  }
  if (query.type === 'SUBJECT_STATISTICS') {
    const marks = await withSqliteRetry(() =>
      prisma.examMark.findMany({
        where: {
          organizationId: context.user.organizationId,
          ...(query.branchId ? { branchId: query.branchId } : {}),
          ...(query.examId ? { examId: query.examId } : {}),
          examStatus: 'PRESENT',
          scoreCenti: { not: null },
        },
      }),
    );
    const examSubjects = await withSqliteRetry(() =>
      prisma.examSubject.findMany({
        where: {
          organizationId: context.user.organizationId,
          id: { in: marks.map((mark) => mark.examSubjectId) },
        },
        include: { subject: true },
      }),
    );
    const examSubjectById = new Map(examSubjects.map((subject) => [subject.id, subject]));
    const bySubject = new Map<
      string,
      { code: string; name: string; count: number; sum: number; max: number }
    >();
    for (const mark of marks) {
      const definition = examSubjectById.get(mark.examSubjectId);
      if (!definition) continue;
      const key = definition.subjectId;
      const entry = bySubject.get(key) ?? {
        code: definition.subject.code,
        name: definition.subject.nameEn,
        count: 0,
        sum: 0,
        max: 0,
      };
      entry.count += 1;
      entry.sum += mark.scoreCenti ?? 0;
      entry.max += definition.maxMarkCenti;
      bySubject.set(key, entry);
    }
    const rows = [...bySubject.entries()].map(([subjectId, entry]) => ({
      subjectId,
      subjectCode: entry.code,
      subjectName: entry.name,
      marks: entry.count,
      averagePercentageBasisPoints:
        entry.max > 0 ? Math.round((entry.sum * 10000) / entry.max) : null,
    }));
    return { type: query.type, rows, summary: { count: rows.length } };
  }
  if (query.type === 'PASS_FAIL') {
    const batches = await listResultBatches(context, {
      branchId: query.branchId,
      academicYearId: query.academicYearId,
      termId: query.termId,
      sectionId: query.sectionId,
    });
    const rows = batches.flatMap((batch) =>
      batch.students.map((student) => ({
        batchCode: batch.code,
        batchStatus: batch.status,
        studentNumber: student.studentNumber,
        studentName: student.nameEn,
        percentageBasisPoints: student.percentageBasisPoints,
        isPass: student.isPass,
      })),
    );
    return {
      type: query.type,
      rows,
      summary: {
        count: rows.length,
        pass: rows.filter((row) => row.isPass === true).length,
        fail: rows.filter((row) => row.isPass === false).length,
        undetermined: rows.filter((row) => row.isPass === null).length,
      },
    };
  }
  if (query.type === 'STUDENT_RESULTS') {
    if (!query.studentId) throw conflict('A student is required for this report');
    const batches = await getStudentResultHistory(context, query.studentId);
    const rows = batches.flatMap((batch) =>
      batch.students.map((student) => ({
        batchCode: batch.code,
        batchStatus: batch.status,
        studentNumber: student.studentNumber,
        studentName: student.nameEn,
        percentageBasisPoints: student.percentageBasisPoints,
        gradeLabelEn: student.gradeLabelEn,
        isPass: student.isPass,
        subjects: student.subjects,
      })),
    );
    return { type: query.type, rows, summary: { count: rows.length } };
  }
  if (query.type === 'SCHEDULE' || query.type === 'EXAM_SCHEDULE') {
    const schedules = await listExamSchedules(context, {
      branchId: query.branchId,
      academicYearId: query.academicYearId,
      termId: query.termId,
      periodId: query.examPeriodId,
      sectionId: query.sectionId,
      includeCancelled: true,
    });
    return {
      type: query.type,
      rows: schedules.map((schedule) => ({
        examId: schedule.examId,
        code: schedule.code,
        name: schedule.nameEn,
        date: schedule.examDate,
        startTime: schedule.startTime,
        durationMinutes: schedule.durationMinutes,
        room: schedule.roomNameEn,
        section: schedule.sectionNameEn,
        status: schedule.status,
        isCancelled: schedule.isCancelled,
      })),
      summary: { count: schedules.length },
    };
  }
  if (query.type === 'MARKS_SHEET' || query.type === 'SECTION_RESULTS') {
    const batches = await listResultBatches(context, {
      branchId: query.branchId,
      academicYearId: query.academicYearId,
      termId: query.termId,
      sectionId: query.sectionId,
    });
    const rows = batches.flatMap((batch) =>
      batch.students.flatMap((student) =>
        student.subjects.map((subject) => ({
          batchCode: batch.code,
          batchStatus: batch.status,
          studentNumber: student.studentNumber,
          studentName: student.nameEn,
          subjectCode: subject.subjectCode,
          subjectName: subject.subjectNameEn,
          scoreCenti: subject.totalScoreCenti,
          maxCenti: subject.totalMaxCenti,
          percentageBasisPoints: subject.weightedPercentageBasisPoints,
          gradeLabelEn: subject.gradeLabelEn,
          isPass: subject.isPass,
        })),
      ),
    );
    return { type: query.type, rows, summary: { count: rows.length } };
  }
  throw conflict('Unknown examination report type');
}
