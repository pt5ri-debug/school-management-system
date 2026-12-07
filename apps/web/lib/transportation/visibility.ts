import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { SecurityError } from '../security/errors';
import type { AuthContext } from '../security/session';
import { hasPermission } from '../security/authorization';
import { TRANSPORTATION_PERMISSIONS } from './constants';

async function linkedStudentIds(context: AuthContext): Promise<string[]> {
  if (!context.user.personProfileId) return [];
  if (context.user.category === 'GUARDIAN') {
    const links = await withSqliteRetry(() =>
      prisma.guardianStudentLink.findMany({
        where: {
          organizationId: context.user.organizationId,
          guardianProfileId: context.user.personProfileId!,
        },
        select: { studentProfileId: true },
      }),
    );
    if (links.length === 0) return [];
    const students = await withSqliteRetry(() =>
      prisma.student.findMany({
        where: {
          organizationId: context.user.organizationId,
          personProfileId: { in: links.map((link) => link.studentProfileId) },
        },
        select: { id: true },
      }),
    );
    return students.map((student) => student.id);
  }
  if (context.user.category === 'STUDENT') {
    const student = await withSqliteRetry(() =>
      prisma.student.findFirst({
        where: {
          organizationId: context.user.organizationId,
          personProfileId: context.user.personProfileId!,
        },
        select: { id: true },
      }),
    );
    return student ? [student.id] : [];
  }
  return [];
}

export async function listLinkedStudentTransportation(context: AuthContext) {
  if (!hasPermission(context, TRANSPORTATION_PERMISSIONS.portalView)) {
    throw new SecurityError(403, 'forbidden', 'You cannot view transportation information');
  }
  const ids = await linkedStudentIds(context);
  if (ids.length === 0) return [];
  const subscriptions = await withSqliteRetry(() =>
    prisma.transportationSubscription.findMany({
      where: {
        organizationId: context.user.organizationId,
        studentId: { in: ids },
        status: { in: ['ACTIVE', 'SUSPENDED', 'PENDING_APPROVAL'] },
      },
      include: {
        student: { include: { personProfile: true } },
        route: true,
        pickupStop: true,
        dropoffStop: true,
        academicYear: true,
      },
      orderBy: { startDate: 'desc' },
    }),
  );
  return subscriptions;
}

export async function getLinkedStudentTransportation(context: AuthContext, studentId: string) {
  if (!hasPermission(context, TRANSPORTATION_PERMISSIONS.portalView)) {
    throw new SecurityError(403, 'forbidden', 'You cannot view transportation information');
  }
  const ids = await linkedStudentIds(context);
  if (!ids.includes(studentId)) {
    throw new SecurityError(404, 'not_found', 'Student was not found');
  }
  const student = await withSqliteRetry(() =>
    prisma.student.findFirst({
      where: { id: studentId, organizationId: context.user.organizationId },
      include: { personProfile: true, branch: true },
    }),
  );
  if (!student) throw new SecurityError(404, 'not_found', 'Student was not found');
  const subscriptions = await withSqliteRetry(() =>
    prisma.transportationSubscription.findMany({
      where: { organizationId: context.user.organizationId, studentId },
      include: {
        route: { include: { stops: { where: { isActive: true }, orderBy: { sequence: 'asc' } } } },
        pickupStop: true,
        dropoffStop: true,
        academicYear: true,
      },
      orderBy: { startDate: 'desc' },
    }),
  );
  const trips = await withSqliteRetry(() =>
    prisma.transportationTrip.findMany({
      where: {
        organizationId: context.user.organizationId,
        students: { some: { studentId } },
      },
      include: {
        route: true,
        students: { where: { studentId } },
      },
      orderBy: { serviceDate: 'desc' },
      take: 20,
    }),
  );
  const incidents = await withSqliteRetry(() =>
    prisma.transportationIncident.findMany({
      where: {
        organizationId: context.user.organizationId,
        studentId,
        status: { in: ['RESOLVED', 'CLOSED'] },
      },
      select: {
        id: true,
        reference: true,
        type: true,
        severity: true,
        occurredAt: true,
        description: true,
        actionTaken: true,
        resolution: true,
        status: true,
      },
      orderBy: { occurredAt: 'desc' },
      take: 20,
    }),
  );
  return {
    student: {
      id: student.id,
      studentNumber: student.studentNumber,
      nameEn: student.personProfile.nameEn,
      nameAr: student.personProfile.nameAr,
      branchNameEn: student.branch.nameEn,
      branchNameAr: student.branch.nameAr,
    },
    subscriptions,
    trips,
    incidents,
  };
}
