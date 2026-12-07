import 'server-only';
import type { z } from 'zod';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import type { AuthContext } from '../security/session';
import { TRANSPORTATION_AUDIT_ACTIONS, TRANSPORTATION_PERMISSIONS } from './constants';
import type { incidentSchema, incidentUpdateSchema } from './schemas';
import {
  accessibleBranchIds,
  dateRangeFilter,
  nextTransportationNumber,
  recordTransportationAudit,
  requireBranch,
  transportationError,
} from './shared';
import { notifyTransportationGuardians } from './notifications';

type IncidentInput = z.infer<typeof incidentSchema>;
type IncidentUpdateInput = z.infer<typeof incidentUpdateSchema>;

function assertManage(context: AuthContext) {
  if (!hasPermission(context, TRANSPORTATION_PERMISSIONS.incidentsManage)) {
    throw transportationError(403, 'forbidden', 'You cannot manage transportation incidents');
  }
}

function assertReview(context: AuthContext) {
  if (!hasPermission(context, TRANSPORTATION_PERMISSIONS.incidentsReview)) {
    throw transportationError(403, 'forbidden', 'You cannot review transportation incidents');
  }
}

export async function listIncidents(
  context: AuthContext,
  query: {
    branchId?: string;
    status?: string;
    tripId?: string;
    studentId?: string;
    from?: string;
    to?: string;
  } = {},
) {
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  return withSqliteRetry(() =>
    prisma.transportationIncident.findMany({
      where: {
        organizationId: context.user.organizationId,
        branchId: { in: branchIds },
        ...(query.status ? { status: query.status } : {}),
        ...(query.tripId ? { tripId: query.tripId } : {}),
        ...(query.studentId ? { studentId: query.studentId } : {}),
        ...(query.from || query.to ? { occurredAt: dateRangeFilter(query.from, query.to) } : {}),
      },
      include: {
        trip: { include: { route: true } },
        student: { include: { personProfile: true } },
        subscription: true,
        history: { orderBy: { createdAt: 'desc' } },
      },
      orderBy: { occurredAt: 'desc' },
      take: 300,
    }),
  );
}

export async function getIncident(context: AuthContext, incidentId: string) {
  const incident = await withSqliteRetry(() =>
    prisma.transportationIncident.findFirst({
      where: { id: incidentId, organizationId: context.user.organizationId },
      include: {
        branch: true,
        trip: { include: { route: true, vehicle: true } },
        student: { include: { personProfile: true } },
        subscription: { include: { route: true } },
        history: { orderBy: { createdAt: 'desc' } },
      },
    }),
  );
  if (!incident) throw transportationError(404, 'incident_not_found', 'Incident was not found');
  await requireBranch(context, incident.branchId);
  return incident;
}

export async function reportIncident(context: AuthContext, input: IncidentInput) {
  assertManage(context);
  await requireBranch(context, input.branchId);
  if (input.tripId) {
    const trip = await withSqliteRetry(() =>
      prisma.transportationTrip.findFirst({
        where: { id: input.tripId!, organizationId: context.user.organizationId },
      }),
    );
    if (!trip || trip.branchId !== input.branchId) {
      throw transportationError(404, 'trip_not_found', 'Trip was not found in this branch');
    }
  }
  if (input.studentId) {
    const student = await withSqliteRetry(() =>
      prisma.student.findFirst({
        where: { id: input.studentId!, organizationId: context.user.organizationId },
      }),
    );
    if (!student || student.branchId !== input.branchId) {
      throw transportationError(404, 'student_not_found', 'Student was not found in this branch');
    }
  }
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const reference = await nextTransportationNumber(tx, {
        organizationId: context.user.organizationId,
        branchId: input.branchId,
        prefix: 'TRINC',
      });
      const incident = await tx.transportationIncident.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          reference,
          tripId: input.tripId ?? null,
          studentId: input.studentId ?? null,
          subscriptionId: input.subscriptionId ?? null,
          type: input.type,
          severity: input.severity,
          occurredAt: input.occurredAt,
          description: input.description,
          actionTaken: input.actionTaken ?? null,
          status: 'OPEN',
          reportedBy: context.user.id,
        },
      });
      await tx.transportationIncidentHistory.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          incidentId: incident.id,
          action: 'REPORTED',
          details: JSON.stringify({ type: input.type, severity: input.severity }),
          changedBy: context.user.id,
        },
      });
      if (input.studentId) {
        const student = await tx.student.findUnique({
          where: { id: input.studentId },
          include: { personProfile: true },
        });
        if (student) {
          await notifyTransportationGuardians(tx, {
            organizationId: context.user.organizationId,
            branchId: input.branchId,
            studentId: student.id,
            studentNameEn: student.personProfile.nameEn,
            studentNameAr: student.personProfile.nameAr,
            type: 'TRANSPORT_INCIDENT',
            titleEn: 'Transportation incident recorded',
            titleAr: 'تم تسجيل حادث نقل',
            bodyEn: `A transportation incident was recorded for ${student.personProfile.nameEn}.`,
            bodyAr: `تم تسجيل حادث نقل للطالب ${student.personProfile.nameAr || student.personProfile.nameEn}.`,
            entityType: 'TransportationIncident',
            entityId: incident.id,
            dedupeKey: `transport:incident:${incident.id}`,
          });
        }
      }
      await recordTransportationAudit(tx, {
        context,
        branchId: input.branchId,
        action: TRANSPORTATION_AUDIT_ACTIONS.incidentReported,
        entityType: 'transportation_incident',
        entityId: incident.id,
        details: { reference, type: input.type, severity: input.severity },
      });
      return incident;
    }),
  );
}

export async function updateIncident(
  context: AuthContext,
  incidentId: string,
  input: IncidentUpdateInput,
) {
  const incident = await getIncident(context, incidentId);
  if (input.action === 'RESOLVE' || input.action === 'CLOSE') assertReview(context);
  else assertManage(context);
  if ((input.action === 'RESOLVE' || input.action === 'CLOSE') && !input.resolution) {
    throw transportationError(400, 'resolution_required', 'Resolution details are required');
  }
  if (incident.status === 'CLOSED') {
    throw transportationError(409, 'incident_closed', 'A closed incident cannot be changed');
  }
  const nextStatus =
    input.action === 'ESCALATE'
      ? 'ESCALATED'
      : input.action === 'REVIEW'
        ? 'UNDER_REVIEW'
        : input.action === 'RESOLVE'
          ? 'RESOLVED'
          : input.action === 'CLOSE'
            ? 'CLOSED'
            : (input.status ?? incident.status);
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const updated = await tx.transportationIncident.update({
        where: { id: incident.id },
        data: {
          severity: input.severity,
          description: input.description,
          actionTaken: input.actionTaken,
          status: nextStatus,
          resolution: input.resolution ?? incident.resolution,
          reviewerId:
            input.action === 'RESOLVE' || input.action === 'CLOSE'
              ? context.user.id
              : incident.reviewerId,
          resolvedAt:
            input.action === 'RESOLVE' || input.action === 'CLOSE'
              ? new Date()
              : incident.resolvedAt,
          version: { increment: 1 },
        },
      });
      await tx.transportationIncidentHistory.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: incident.branchId,
          incidentId: incident.id,
          action: input.action,
          details: JSON.stringify({
            reason: input.reason,
            fromStatus: incident.status,
            toStatus: nextStatus,
            resolution: input.resolution ?? null,
          }),
          changedBy: context.user.id,
        },
      });
      await recordTransportationAudit(tx, {
        context,
        branchId: incident.branchId,
        action:
          input.action === 'RESOLVE' || input.action === 'CLOSE'
            ? TRANSPORTATION_AUDIT_ACTIONS.incidentResolved
            : TRANSPORTATION_AUDIT_ACTIONS.incidentUpdated,
        entityType: 'transportation_incident',
        entityId: incident.id,
        details: { action: input.action, reason: input.reason, status: nextStatus },
      });
      return updated;
    }),
  );
}
