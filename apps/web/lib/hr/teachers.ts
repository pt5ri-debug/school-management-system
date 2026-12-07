import 'server-only';
import type { z } from 'zod';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import { HR_AUDIT_ACTIONS, HR_PERMISSIONS } from './constants';
import type { teacherAssignmentSchema, teacherStageSchema, teacherSubjectSchema } from './schemas';
import {
  accessibleBranchIds,
  assertPermission,
  dateOnly,
  getEmployee,
  hrError,
  recordHrAudit,
  requireBranch,
} from './shared';

type SubjectInput = z.infer<typeof teacherSubjectSchema>;
type StageInput = z.infer<typeof teacherStageSchema>;
type AssignmentInput = z.infer<typeof teacherAssignmentSchema>;

export async function listTeacherData(context: AuthContext, employeeId: string) {
  assertPermission(context, HR_PERMISSIONS.employeeView);
  const employee = await getEmployee(context, employeeId);
  const [subjects, stages, assignments] = await Promise.all([
    prisma.hrTeacherSubject.findMany({
      where: { organizationId: context.user.organizationId, employeeId: employee.id },
      include: { subject: true },
    }),
    prisma.hrTeacherStage.findMany({
      where: { organizationId: context.user.organizationId, employeeId: employee.id },
      include: { stage: true },
    }),
    prisma.hrTeacherClassAssignment.findMany({
      where: { organizationId: context.user.organizationId, employeeId: employee.id },
      include: { academicYear: true, grade: true, section: true, classroom: true, subject: true },
      orderBy: { effectiveFrom: 'desc' },
    }),
  ]);
  return { employee, subjects, stages, assignments };
}

export async function addTeacherSubject(context: AuthContext, input: SubjectInput) {
  assertPermission(context, HR_PERMISSIONS.teacherManage);
  const employee = await getEmployee(context, input.employeeId);
  const subject = await withSqliteRetry(() =>
    prisma.subject.findFirst({
      where: { id: input.subjectId ?? undefined, organizationId: context.user.organizationId },
    }),
  );
  if (!subject) throw hrError(400, 'invalid_subject', 'Subject was not found');
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const existing = await tx.hrTeacherSubject.findFirst({
        where: {
          organizationId: context.user.organizationId,
          employeeId: employee.id,
          subjectId: subject.id,
        },
      });
      if (existing)
        throw hrError(409, 'teacher_subject_exists', 'This subject is already recorded');
      const created = await tx.hrTeacherSubject.create({
        data: {
          organizationId: context.user.organizationId,
          employeeId: employee.id,
          subjectId: subject.id,
          isPrimary: input.isPrimary ?? false,
          notes: input.notes ?? null,
          createdBy: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: employee.branchId,
        action: HR_AUDIT_ACTIONS.teacherDataSaved,
        entityType: 'hr_teacher_subject',
        entityId: created.id,
        details: { employeeId: employee.id, subjectId: subject.id },
      });
      return created;
    }),
  );
}

export async function addTeacherStage(context: AuthContext, input: StageInput) {
  assertPermission(context, HR_PERMISSIONS.teacherManage);
  const employee = await getEmployee(context, input.employeeId);
  const stage = await withSqliteRetry(() =>
    prisma.educationalStage.findFirst({
      where: { id: input.stageId, organizationId: context.user.organizationId },
    }),
  );
  if (!stage) throw hrError(400, 'invalid_stage', 'Educational stage was not found');
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const existing = await tx.hrTeacherStage.findFirst({
        where: {
          organizationId: context.user.organizationId,
          employeeId: employee.id,
          stageId: stage.id,
        },
      });
      if (existing) throw hrError(409, 'teacher_stage_exists', 'This stage is already recorded');
      const created = await tx.hrTeacherStage.create({
        data: {
          organizationId: context.user.organizationId,
          employeeId: employee.id,
          stageId: stage.id,
          notes: input.notes ?? null,
          createdBy: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: employee.branchId,
        action: HR_AUDIT_ACTIONS.teacherDataSaved,
        entityType: 'hr_teacher_stage',
        entityId: created.id,
        details: { employeeId: employee.id, stageId: stage.id },
      });
      return created;
    }),
  );
}

export async function listTeacherAssignments(
  context: AuthContext,
  query: { branchId?: string; academicYearId?: string } = {},
) {
  assertPermission(context, HR_PERMISSIONS.employeeView);
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  return withSqliteRetry(() =>
    prisma.hrTeacherClassAssignment.findMany({
      where: {
        organizationId: context.user.organizationId,
        branchId: { in: branchIds },
        ...(query.academicYearId ? { academicYearId: query.academicYearId } : {}),
      },
      include: {
        employee: { select: { id: true, employeeNumber: true, nameEn: true, nameAr: true } },
        branch: true,
        academicYear: true,
        grade: true,
        section: true,
        classroom: true,
        subject: true,
      },
      orderBy: { effectiveFrom: 'desc' },
      take: 300,
    }),
  );
}

export async function createTeacherAssignment(context: AuthContext, input: AssignmentInput) {
  assertPermission(context, HR_PERMISSIONS.teacherManage);
  const employee = await getEmployee(context, input.employeeId);
  const year = await withSqliteRetry(() =>
    prisma.academicYear.findFirst({
      where: { id: input.academicYearId, organizationId: context.user.organizationId },
    }),
  );
  if (!year) throw hrError(400, 'invalid_academic_year', 'Academic year was not found');
  if (input.sectionId) {
    const section = await withSqliteRetry(() =>
      prisma.section.findFirst({
        where: {
          id: input.sectionId ?? undefined,
          organizationId: context.user.organizationId,
          branchId: employee.branchId,
          academicYearId: year.id,
        },
      }),
    );
    if (!section)
      throw hrError(400, 'invalid_section', 'Section was not found for this branch and year');
  }
  if (input.classroomId) {
    const classroom = await withSqliteRetry(() =>
      prisma.classroom.findFirst({
        where: {
          id: input.classroomId ?? undefined,
          organizationId: context.user.organizationId,
          branchId: employee.branchId,
        },
      }),
    );
    if (!classroom) throw hrError(400, 'invalid_classroom', 'Classroom was not found');
  }
  if (input.gradeId) {
    const grade = await withSqliteRetry(() =>
      prisma.grade.findFirst({
        where: { id: input.gradeId ?? undefined, organizationId: context.user.organizationId },
      }),
    );
    if (!grade) throw hrError(400, 'invalid_grade', 'Grade was not found');
  }
  if (input.subjectId) {
    const subject = await withSqliteRetry(() =>
      prisma.subject.findFirst({
        where: { id: input.subjectId ?? undefined, organizationId: context.user.organizationId },
      }),
    );
    if (!subject) throw hrError(400, 'invalid_subject', 'Subject was not found');
  }
  const effectiveFrom = dateOnly(input.effectiveFrom);
  const effectiveTo = input.effectiveTo ? dateOnly(input.effectiveTo) : null;
  if (effectiveTo && effectiveTo < effectiveFrom) {
    throw hrError(400, 'invalid_dates', 'Effective end must be after effective start');
  }
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const created = await tx.hrTeacherClassAssignment.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: employee.branchId,
          employeeId: employee.id,
          academicYearId: year.id,
          gradeId: input.gradeId ?? null,
          sectionId: input.sectionId ?? null,
          classroomId: input.classroomId ?? null,
          subjectId: input.subjectId ?? null,
          role: input.role ?? 'TEACHER',
          effectiveFrom,
          effectiveTo,
          notes: input.notes ?? null,
          assignedBy: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: employee.branchId,
        action: HR_AUDIT_ACTIONS.teacherDataSaved,
        entityType: 'hr_teacher_class_assignment',
        entityId: created.id,
        details: {
          employeeId: employee.id,
          academicYearId: year.id,
          sectionId: input.sectionId ?? null,
          subjectId: input.subjectId ?? null,
        },
      });
      return created;
    }),
  );
}
