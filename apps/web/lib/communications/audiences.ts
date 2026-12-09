import 'server-only';
import type { Prisma } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import type { AuthContext } from '../security/session';
import { AUDIENCE_TARGET_TYPES, type AudienceTargetType } from './constants';
import { communicationError, requireBranch, type CommunicationClient } from './shared';

export interface AudienceInput {
  targetType: AudienceTargetType | string;
  targetId?: string | null;
}

export interface ResolvedRecipient {
  userId: string;
  studentId: string | null;
}

function assertTargetType(value: string): AudienceTargetType {
  if (!AUDIENCE_TARGET_TYPES.includes(value as AudienceTargetType)) {
    throw communicationError(400, 'invalid_audience', 'Audience type is not supported');
  }
  return value as AudienceTargetType;
}

async function assertTarget(
  client: CommunicationClient,
  organizationId: string,
  branchId: string | null,
  audience: AudienceInput,
): Promise<void> {
  const type = assertTargetType(audience.targetType);
  const targetId = audience.targetId ?? null;
  if (type === 'ALL_ORGANIZATION') return;
  if (!targetId) {
    throw communicationError(400, 'audience_target_required', 'A target is required');
  }
  if (type === 'BRANCH') {
    const branch = await client.branch.findFirst({
      where: { organizationId, id: targetId, isActive: true },
      select: { id: true },
    });
    if (!branch || (branchId && branch.id !== branchId)) {
      throw communicationError(404, 'audience_target_not_found', 'Audience branch was not found');
    }
  } else if (type === 'STAGE') {
    const stage = await client.educationalStage.findFirst({
      where: { organizationId, id: targetId, isActive: true },
      select: { id: true },
    });
    if (!stage) {
      throw communicationError(404, 'audience_target_not_found', 'Educational stage was not found');
    }
  } else if (type === 'GRADE') {
    const grade = await client.grade.findFirst({
      where: { organizationId, id: targetId, isActive: true },
      select: { id: true },
    });
    if (!grade) {
      throw communicationError(404, 'audience_target_not_found', 'Grade was not found');
    }
  } else if (type === 'SECTION') {
    const section = await client.section.findFirst({
      where: {
        organizationId,
        id: targetId,
        ...(branchId ? { branchId } : {}),
      },
      select: { id: true },
    });
    if (!section) {
      throw communicationError(404, 'audience_target_not_found', 'Section was not found');
    }
  } else if (type === 'DEPARTMENT') {
    const department = await client.hrDepartment.findFirst({
      where: {
        organizationId,
        id: targetId,
        ...(branchId ? { branchId } : {}),
        isActive: true,
      },
      select: { id: true },
    });
    if (!department) {
      throw communicationError(404, 'audience_target_not_found', 'Department was not found');
    }
  } else if (type === 'USER') {
    const user = await client.user.findFirst({
      where: {
        organizationId,
        id: targetId,
        isActive: true,
        ...(branchId
          ? { OR: [{ allBranches: true }, { branchAccess: { some: { branchId } } }] }
          : {}),
      },
      select: { id: true },
    });
    if (!user) {
      throw communicationError(404, 'audience_target_not_found', 'User was not found');
    }
  }
}

async function studentRecipients(
  client: CommunicationClient,
  organizationId: string,
  studentWhere: Prisma.StudentWhereInput,
): Promise<ResolvedRecipient[]> {
  const students = await client.student.findMany({
    where: {
      organizationId,
      status: 'ACTIVE',
      ...studentWhere,
    },
    select: {
      id: true,
      personProfileId: true,
      personProfile: { select: { user: { select: { id: true, isActive: true } } } },
    },
  });
  if (students.length === 0) return [];
  const byStudentProfile = new Map(students.map((student) => [student.personProfileId, student]));
  const links = await client.guardianStudentLink.findMany({
    where: {
      organizationId,
      studentProfileId: { in: [...byStudentProfile.keys()] },
      canReceiveCommunications: true,
    },
    select: { guardianProfileId: true, studentProfileId: true },
  });
  const guardians = await client.personProfile.findMany({
    where: {
      organizationId,
      id: { in: [...new Set(links.map((link) => link.guardianProfileId))] },
      profileType: 'GUARDIAN',
    },
    select: { id: true, user: { select: { id: true, isActive: true } } },
  });
  const guardianUserByProfile = new Map(
    guardians.map((guardian) => [guardian.id, guardian.user?.isActive ? guardian.user.id : null]),
  );
  const recipients = new Map<string, string | null>();
  for (const student of students) {
    if (student.personProfile?.user?.isActive) {
      recipients.set(student.personProfile.user.id, student.id);
    }
  }
  for (const link of links) {
    const userId = guardianUserByProfile.get(link.guardianProfileId);
    const student = byStudentProfile.get(link.studentProfileId);
    if (!userId || !student) continue;
    if (recipients.has(userId) && recipients.get(userId) !== student.id) {
      recipients.set(userId, null);
    } else if (!recipients.has(userId)) {
      recipients.set(userId, student.id);
    }
  }
  return [...recipients.entries()].map(([userId, studentId]) => ({ userId, studentId }));
}

export async function resolveAudienceRecipients(
  client: CommunicationClient,
  organizationId: string,
  branchId: string | null,
  audiences: AudienceInput[],
): Promise<ResolvedRecipient[]> {
  if (audiences.length === 0) {
    throw communicationError(400, 'audience_required', 'At least one audience is required');
  }
  const recipients = new Map<string, string | null>();
  const add = (userId: string, studentId: string | null = null) => {
    if (recipients.has(userId) && recipients.get(userId) !== studentId) {
      recipients.set(userId, null);
    } else if (!recipients.has(userId)) {
      recipients.set(userId, studentId);
    }
  };
  for (const audience of audiences) {
    await assertTarget(client, organizationId, branchId, audience);
    const type = assertTargetType(audience.targetType);
    const targetId = audience.targetId ?? null;
    if (type === 'ALL_ORGANIZATION') {
      const users = await client.user.findMany({
        where: {
          organizationId,
          isActive: true,
          ...(branchId
            ? {
                OR: [
                  { allBranches: true },
                  { defaultBranchId: branchId },
                  { branchAccess: { some: { branchId } } },
                ],
              }
            : {}),
        },
        select: { id: true },
      });
      users.forEach((user) => add(user.id));
      const students = await studentRecipients(
        client,
        organizationId,
        branchId ? { branchId } : {},
      );
      students.forEach((recipient) => add(recipient.userId, recipient.studentId));
    } else if (type === 'BRANCH') {
      const users = await client.user.findMany({
        where: {
          organizationId,
          isActive: true,
          OR: [
            { allBranches: true },
            { defaultBranchId: targetId ?? undefined },
            { branchAccess: { some: { branchId: targetId ?? undefined } } },
          ],
        },
        select: { id: true },
      });
      users.forEach((user) => add(user.id));
      const students = await studentRecipients(client, organizationId, {
        branchId: targetId ?? undefined,
      });
      students.forEach((recipient) => add(recipient.userId, recipient.studentId));
    } else if (type === 'STAGE' || type === 'GRADE' || type === 'SECTION') {
      const enrollments = await client.studentEnrollment.findMany({
        where: {
          organizationId,
          status: 'ACTIVE',
          ...(branchId ? { branchId } : {}),
          ...(type === 'STAGE' ? { stageId: targetId ?? undefined } : {}),
          ...(type === 'GRADE' ? { gradeId: targetId ?? undefined } : {}),
          ...(type === 'SECTION' ? { sectionId: targetId ?? undefined } : {}),
        },
        select: { studentId: true },
      });
      const studentIds = [...new Set(enrollments.map((enrollment) => enrollment.studentId))];
      if (studentIds.length > 0) {
        const students = await studentRecipients(client, organizationId, {
          id: { in: studentIds },
        });
        students.forEach((recipient) => add(recipient.userId, recipient.studentId));
      }
      if (type === 'SECTION') {
        const teacherAssignments = await client.hrTeacherClassAssignment.findMany({
          where: { organizationId, sectionId: targetId ?? undefined, effectiveTo: null },
          select: { employee: { select: { userId: true, isActive: true } } },
        });
        teacherAssignments.forEach((assignment) => {
          if (assignment.employee.isActive && assignment.employee.userId) {
            add(assignment.employee.userId);
          }
        });
      }
    } else if (type === 'DEPARTMENT' || type === 'TEACHERS' || type === 'EMPLOYEES') {
      const employees = await client.hrEmployee.findMany({
        where: {
          organizationId,
          isActive: true,
          userId: { not: null },
          ...(branchId ? { branchId } : {}),
          ...(type === 'DEPARTMENT' ? { departmentId: targetId ?? undefined } : {}),
          ...(type === 'TEACHERS'
            ? {
                OR: [
                  { employmentType: { isTeaching: true } },
                  { teacherAssignments: { some: { effectiveTo: null } } },
                ],
              }
            : {}),
        },
        select: { userId: true },
      });
      employees.forEach((employee) => {
        if (employee.userId) add(employee.userId);
      });
    } else if (type === 'STUDENTS') {
      const students = await studentRecipients(client, organizationId, {
        ...(branchId ? { branchId } : {}),
      });
      students.forEach((recipient) => add(recipient.userId, recipient.studentId));
    } else if (type === 'GUARDIANS') {
      const guardians = await client.guardian.findMany({
        where: {
          organizationId,
          isActive: true,
          ...(branchId ? { branchId } : {}),
        },
        select: { personProfile: { select: { user: { select: { id: true, isActive: true } } } } },
      });
      guardians.forEach((guardian) => {
        if (guardian.personProfile?.user?.isActive) add(guardian.personProfile.user.id);
      });
    } else if (type === 'USER' && targetId) {
      add(targetId);
    }
  }
  return [...recipients.entries()].map(([userId, studentId]) => ({ userId, studentId }));
}

export async function validateAudiences(
  context: AuthContext,
  branchId: string | null,
  audiences: AudienceInput[],
): Promise<void> {
  if (branchId) await requireBranch(context, branchId);
  for (const audience of audiences) {
    await assertTarget(prisma, context.user.organizationId, branchId, audience);
  }
}
