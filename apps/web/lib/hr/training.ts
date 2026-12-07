import 'server-only';
import type { z } from 'zod';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import { HR_AUDIT_ACTIONS, HR_PERMISSIONS } from './constants';
import type { trainingAttendeeSchema, trainingCourseSchema, trainingPlanSchema } from './schemas';
import {
  accessibleBranchIds,
  assertPermission,
  dateOnly,
  getEmployee,
  hrError,
  recordHrAudit,
  requireBranch,
} from './shared';

type CourseInput = z.infer<typeof trainingCourseSchema>;
type AttendeeInput = z.infer<typeof trainingAttendeeSchema>;
type PlanInput = z.infer<typeof trainingPlanSchema>;

export async function listTrainingCourses(context: AuthContext, branchId?: string) {
  assertPermission(context, HR_PERMISSIONS.trainingView);
  const branchIds = branchId ? [branchId] : await accessibleBranchIds(context);
  if (branchId) await requireBranch(context, branchId);
  return withSqliteRetry(() =>
    prisma.hrTrainingCourse.findMany({
      where: { organizationId: context.user.organizationId, branchId: { in: branchIds } },
      include: { branch: true, _count: { select: { attendees: true } } },
      orderBy: { startDate: 'desc' },
      take: 300,
    }),
  );
}

export async function createTrainingCourse(context: AuthContext, input: CourseInput) {
  assertPermission(context, HR_PERMISSIONS.trainingManage);
  await requireBranch(context, input.branchId);
  if (input.endDate && input.endDate < input.startDate) {
    throw hrError(400, 'invalid_dates', 'Training end date must be after the start date');
  }
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const created = await tx.hrTrainingCourse.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          code: input.code,
          titleEn: input.titleEn,
          titleAr: input.titleAr,
          provider: input.provider,
          category: input.category,
          startDate: dateOnly(input.startDate),
          endDate: input.endDate ? dateOnly(input.endDate) : null,
          durationHours: input.durationHours ?? null,
          deliveryMethod: input.deliveryMethod,
          location: input.location ?? null,
          status: input.status ?? 'PLANNED',
          description: input.description ?? null,
          createdBy: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: created.branchId,
        action: HR_AUDIT_ACTIONS.trainingCourseCreated,
        entityType: 'hr_training_course',
        entityId: created.id,
        details: { code: created.code, titleEn: created.titleEn },
      });
      return created;
    }),
  );
}

export async function listTrainingAttendees(context: AuthContext, courseId?: string) {
  assertPermission(context, HR_PERMISSIONS.trainingView);
  const courses = courseId
    ? await withSqliteRetry(() =>
        prisma.hrTrainingCourse.findMany({
          where: { id: courseId, organizationId: context.user.organizationId },
          select: { id: true },
        }),
      )
    : [];
  const branchIds = await accessibleBranchIds(context);
  return withSqliteRetry(() =>
    prisma.hrTrainingAttendee.findMany({
      where: {
        organizationId: context.user.organizationId,
        branchId: { in: branchIds },
        ...(courseId ? { courseId: { in: courses.map((course) => course.id) } } : {}),
      },
      include: {
        course: true,
        employee: { select: { id: true, employeeNumber: true, nameEn: true, nameAr: true } },
        branch: true,
        attachment: { select: { id: true, originalName: true, mimeType: true, sizeBytes: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 300,
    }),
  );
}

export async function saveTrainingAttendee(context: AuthContext, input: AttendeeInput) {
  assertPermission(context, HR_PERMISSIONS.trainingManage);
  const employee = await getEmployee(context, input.employeeId);
  const course = await withSqliteRetry(() =>
    prisma.hrTrainingCourse.findFirst({
      where: {
        id: input.courseId,
        organizationId: context.user.organizationId,
        branchId: employee.branchId,
      },
    }),
  );
  if (!course) throw hrError(400, 'invalid_course', 'Training course was not found');
  if (input.attachmentId) {
    const attachment = await withSqliteRetry(() =>
      prisma.attachment.findFirst({
        where: {
          id: input.attachmentId ?? undefined,
          organizationId: context.user.organizationId,
          branchId: employee.branchId,
        },
      }),
    );
    if (!attachment) throw hrError(400, 'invalid_attachment', 'Attachment was not found');
  }
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const attendee = await tx.hrTrainingAttendee.upsert({
        where: {
          organizationId_courseId_employeeId: {
            organizationId: context.user.organizationId,
            courseId: course.id,
            employeeId: employee.id,
          },
        },
        create: {
          organizationId: context.user.organizationId,
          branchId: employee.branchId,
          courseId: course.id,
          employeeId: employee.id,
          completionStatus: input.completionStatus ?? 'REGISTERED',
          certificateReference: input.certificateReference ?? null,
          score: input.score ?? null,
          feedback: input.feedback ?? null,
          attachmentId: input.attachmentId ?? null,
          createdBy: context.user.id,
        },
        update: {
          ...(input.completionStatus === undefined
            ? {}
            : { completionStatus: input.completionStatus }),
          ...(input.certificateReference === undefined
            ? {}
            : { certificateReference: input.certificateReference }),
          ...(input.score === undefined ? {} : { score: input.score }),
          ...(input.feedback === undefined ? {} : { feedback: input.feedback }),
          ...(input.attachmentId === undefined ? {} : { attachmentId: input.attachmentId }),
          updatedBy: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: employee.branchId,
        action: HR_AUDIT_ACTIONS.trainingAttendeeSaved,
        entityType: 'hr_training_attendee',
        entityId: attendee.id,
        details: {
          courseId: course.id,
          employeeId: employee.id,
          completionStatus: attendee.completionStatus,
        },
      });
      return attendee;
    }),
  );
}

export async function listTrainingPlans(context: AuthContext, employeeId?: string) {
  assertPermission(context, HR_PERMISSIONS.trainingView);
  const branchIds = await accessibleBranchIds(context);
  return withSqliteRetry(() =>
    prisma.hrTrainingPlan.findMany({
      where: {
        organizationId: context.user.organizationId,
        branchId: { in: branchIds },
        ...(employeeId ? { employeeId } : {}),
      },
      include: {
        employee: { select: { id: true, employeeNumber: true, nameEn: true, nameAr: true } },
        branch: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 300,
    }),
  );
}

export async function saveTrainingPlan(context: AuthContext, input: PlanInput) {
  assertPermission(context, HR_PERMISSIONS.trainingManage);
  const employee = await getEmployee(context, input.employeeId);
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const created = await tx.hrTrainingPlan.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: employee.branchId,
          employeeId: employee.id,
          titleEn: input.titleEn,
          titleAr: input.titleAr,
          description: input.description ?? null,
          targetDate: input.targetDate ? dateOnly(input.targetDate) : null,
          status: input.status ?? 'PLANNED',
          createdBy: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: employee.branchId,
        action: HR_AUDIT_ACTIONS.trainingPlanSaved,
        entityType: 'hr_training_plan',
        entityId: created.id,
        details: { employeeId: employee.id, titleEn: created.titleEn },
      });
      return created;
    }),
  );
}
