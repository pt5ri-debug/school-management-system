import 'server-only';
import type { z } from 'zod';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import type { AuthContext } from '../security/session';
import {
  TRANSPORTATION_AUDIT_ACTIONS,
  TRANSPORTATION_PERMISSIONS,
  TRANSPORTATION_TRIP_STUDENT_STATUSES,
} from './constants';
import type { movementSchema, tripActionSchema, tripSchema } from './schemas';
import {
  accessibleBranchIds,
  assertDriverAssignable,
  assertSupervisorAssignable,
  assertVehicleAssignable,
  dateOnly,
  dateRangeFilter,
  parseCsvNumbers,
  recordTransportationAudit,
  requireBranch,
  requireEnabledSetting,
  timeOnDate,
  transportationError,
} from './shared';
import { notifyTransportationGuardians } from './notifications';

type TripInput = z.infer<typeof tripSchema>;
type TripActionInput = z.infer<typeof tripActionSchema>;
type MovementInput = z.infer<typeof movementSchema>;

function assertManage(context: AuthContext) {
  if (!hasPermission(context, TRANSPORTATION_PERMISSIONS.tripsManage)) {
    throw transportationError(403, 'forbidden', 'You cannot manage transportation trips');
  }
}

function assertMovementPermission(context: AuthContext) {
  if (!hasPermission(context, TRANSPORTATION_PERMISSIONS.movementsRecord)) {
    throw transportationError(403, 'forbidden', 'You cannot record student movement');
  }
}

export async function listTrips(
  context: AuthContext,
  query: {
    branchId?: string;
    academicYearId?: string;
    routeId?: string;
    vehicleId?: string;
    driverId?: string;
    supervisorId?: string;
    status?: string;
    from?: string;
    to?: string;
    tripId?: string;
  } = {},
) {
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  return withSqliteRetry(() =>
    prisma.transportationTrip.findMany({
      where: {
        organizationId: context.user.organizationId,
        branchId: { in: branchIds },
        ...(query.academicYearId ? { academicYearId: query.academicYearId } : {}),
        ...(query.routeId ? { routeId: query.routeId } : {}),
        ...(query.vehicleId ? { vehicleId: query.vehicleId } : {}),
        ...(query.driverId ? { driverId: query.driverId } : {}),
        ...(query.supervisorId ? { supervisorId: query.supervisorId } : {}),
        ...(query.status ? { status: query.status } : {}),
        ...(query.tripId ? { id: query.tripId } : {}),
        ...(query.from || query.to ? { serviceDate: dateRangeFilter(query.from, query.to) } : {}),
      },
      include: {
        route: true,
        vehicle: true,
        driver: { include: { user: { select: { nameEn: true, nameAr: true } } } },
        supervisor: { include: { user: { select: { nameEn: true, nameAr: true } } } },
        _count: { select: { students: true, incidents: true } },
      },
      orderBy: [{ serviceDate: 'desc' }, { scheduledStart: 'asc' }],
      take: 300,
    }),
  );
}

export async function getTrip(context: AuthContext, tripId: string) {
  const trip = await withSqliteRetry(() =>
    prisma.transportationTrip.findFirst({
      where: { id: tripId, organizationId: context.user.organizationId },
      include: {
        branch: true,
        route: { include: { stops: { orderBy: { sequence: 'asc' } } } },
        academicYear: true,
        vehicle: true,
        driver: { include: { user: { select: { nameEn: true, nameAr: true, email: true } } } },
        supervisor: { include: { user: { select: { nameEn: true, nameAr: true, email: true } } } },
        stops: { orderBy: { sequence: 'asc' } },
        students: {
          include: {
            student: { include: { personProfile: true } },
            pickupStop: true,
            dropoffStop: true,
            movementEvents: { orderBy: { eventAt: 'asc' } },
          },
          orderBy: { createdAt: 'asc' },
        },
        incidents: { orderBy: { occurredAt: 'desc' } },
      },
    }),
  );
  if (!trip) throw transportationError(404, 'trip_not_found', 'Trip was not found');
  await requireBranch(context, trip.branchId);
  return trip;
}

function derivedTimes(routeStops: Array<{ expectedTime: string }>, serviceDate: Date) {
  if (routeStops.length === 0) {
    throw transportationError(
      409,
      'route_has_no_stops',
      'A route with stops is required before creating a trip',
    );
  }
  const first = routeStops[0];
  const last = routeStops[routeStops.length - 1];
  if (!first || !last) {
    throw transportationError(
      409,
      'route_has_no_stops',
      'A route with stops is required before creating a trip',
    );
  }
  const start = timeOnDate(serviceDate, first.expectedTime);
  const end = timeOnDate(serviceDate, last.expectedTime);
  if (end <= start) {
    throw transportationError(
      409,
      'invalid_route_times',
      'Route stop times must be in ascending order',
    );
  }
  return { start, end };
}

export async function createTrip(context: AuthContext, input: TripInput) {
  assertManage(context);
  const route = await withSqliteRetry(() =>
    prisma.transportationRoute.findFirst({
      where: { id: input.routeId, organizationId: context.user.organizationId },
      include: {
        stops: { where: { isActive: true }, orderBy: { sequence: 'asc' } },
        defaultVehicle: true,
        defaultDriver: true,
        defaultSupervisor: true,
        academicYear: true,
      },
    }),
  );
  if (!route) throw transportationError(404, 'route_not_found', 'Route was not found');
  await requireBranch(context, route.branchId);
  if (route.status !== 'ACTIVE') {
    throw transportationError(409, 'route_not_active', 'Only an active route can create a trip');
  }
  if (route.direction !== 'BOTH' && route.direction !== input.servicePeriod) {
    throw transportationError(
      409,
      'route_direction_mismatch',
      'Route direction does not match the trip period',
    );
  }
  const serviceDate = dateOnly(input.serviceDate);
  if (
    serviceDate < dateOnly(route.academicYear.startsOn) ||
    serviceDate > dateOnly(route.academicYear.endsOn)
  ) {
    throw transportationError(
      409,
      'outside_academic_year',
      'Trip date must fall within the academic year',
    );
  }
  if (!parseCsvNumbers(route.operatingDays).includes(serviceDate.getUTCDay())) {
    throw transportationError(
      409,
      'non_operating_day',
      'The route does not operate on this weekday',
    );
  }
  await requireEnabledSetting(context, route.branchId, route.academicYearId);

  const vehicleId = input.vehicleId ?? route.defaultVehicleId;
  if (!vehicleId) {
    throw transportationError(400, 'vehicle_required', 'A vehicle is required for a trip');
  }
  const vehicle = await assertVehicleAssignable(prisma, {
    organizationId: context.user.organizationId,
    branchId: route.branchId,
    vehicleId,
    serviceDate,
    servicePeriod: input.servicePeriod,
  });
  const driverId = input.driverId ?? route.defaultDriverId;
  if (!driverId) {
    throw transportationError(400, 'driver_required', 'A driver is required for a trip');
  }
  await assertDriverAssignable(prisma, {
    organizationId: context.user.organizationId,
    branchId: route.branchId,
    driverId,
    serviceDate,
  });
  const supervisorId = input.supervisorId ?? route.defaultSupervisorId;
  if (supervisorId) {
    await assertSupervisorAssignable(prisma, {
      organizationId: context.user.organizationId,
      branchId: route.branchId,
      supervisorId,
    });
  }

  const subscriptions = await withSqliteRetry(() =>
    prisma.transportationSubscription.findMany({
      where: {
        organizationId: context.user.organizationId,
        branchId: route.branchId,
        routeId: route.id,
        academicYearId: route.academicYearId,
        status: 'ACTIVE',
        startDate: { lte: serviceDate },
        endDate: { gte: serviceDate },
        servicePeriod: { in: ['BOTH', input.servicePeriod] },
      },
      include: { student: { include: { personProfile: true } } },
    }),
  );
  if (subscriptions.length > vehicle.passengerCapacity) {
    throw transportationError(
      409,
      'vehicle_capacity_exceeded',
      'The vehicle cannot carry all allocated students',
      {
        capacity: vehicle.passengerCapacity,
        allocated: subscriptions.length,
      },
    );
  }

  const times =
    input.scheduledStart && input.scheduledEnd
      ? { start: input.scheduledStart, end: input.scheduledEnd }
      : derivedTimes(route.stops, serviceDate);
  if (times.end <= times.start) {
    throw transportationError(
      400,
      'invalid_trip_times',
      'Scheduled end must be after scheduled start',
    );
  }

  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const trip = await tx.transportationTrip.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: route.branchId,
          routeId: route.id,
          academicYearId: route.academicYearId,
          serviceDate,
          servicePeriod: input.servicePeriod,
          vehicleId,
          driverId,
          supervisorId: supervisorId ?? null,
          scheduledStart: times.start,
          scheduledEnd: times.end,
          status: 'PLANNED',
          notes: input.notes ?? null,
          createdBy: context.user.id,
        },
      });
      await tx.transportationTripStop.createMany({
        data: route.stops.map((stop) => ({
          organizationId: context.user.organizationId,
          branchId: route.branchId,
          tripId: trip.id,
          stopId: stop.id,
          sequence: stop.sequence,
          nameEn: stop.nameEn,
          nameAr: stop.nameAr,
          addressEn: stop.addressEn,
          addressAr: stop.addressAr,
          expectedTime: stop.expectedTime,
        })),
      });
      for (const subscription of subscriptions) {
        const tripStudent = await tx.transportationTripStudent.create({
          data: {
            organizationId: context.user.organizationId,
            branchId: route.branchId,
            tripId: trip.id,
            studentId: subscription.studentId,
            subscriptionId: subscription.id,
            pickupStopId: subscription.pickupStopId,
            dropoffStopId: subscription.dropoffStopId,
            status: 'EXPECTED',
          },
        });
        await tx.transportationMovementEvent.create({
          data: {
            organizationId: context.user.organizationId,
            branchId: route.branchId,
            tripId: trip.id,
            tripStudentId: tripStudent.id,
            eventType: 'EXPECTED',
            eventAt: new Date(),
            recordedBy: context.user.id,
          },
        });
      }
      await recordTransportationAudit(tx, {
        context,
        branchId: trip.branchId,
        action: TRANSPORTATION_AUDIT_ACTIONS.tripCreated,
        entityType: 'transportation_trip',
        entityId: trip.id,
        details: {
          routeId: route.id,
          serviceDate: serviceDate.toISOString(),
          passengers: subscriptions.length,
        },
      });
      return trip;
    }),
  );
}

export async function actOnTrip(context: AuthContext, tripId: string, input: TripActionInput) {
  assertManage(context);
  const trip = await getTrip(context, tripId);
  const setting = await withSqliteRetry(() =>
    prisma.transportationSetting.findFirst({
      where: {
        organizationId: context.user.organizationId,
        branchId: trip.branchId,
        academicYearId: trip.academicYearId,
      },
    }),
  );
  const now = input.occurredAt ?? new Date();
  if (input.action === 'COMPLETE') {
    if (setting?.requireTripReconciliation !== false) {
      const unresolved = await withSqliteRetry(() =>
        prisma.transportationTripStudent.count({
          where: {
            organizationId: context.user.organizationId,
            tripId: trip.id,
            status: { in: ['EXPECTED', 'BOARDED'] },
          },
        }),
      );
      if (unresolved > 0) {
        throw transportationError(
          409,
          'trip_reconciliation_required',
          'All expected students must be reconciled before completing the trip',
          { unresolved },
        );
      }
    }
  }
  if (input.action === 'CANCEL' && !input.reason) {
    throw transportationError(
      400,
      'cancellation_reason_required',
      'A cancellation reason is required',
    );
  }
  if (input.action === 'INTERRUPT' && !input.reason) {
    throw transportationError(
      400,
      'interruption_reason_required',
      'An interruption reason is required',
    );
  }
  const nextStatus =
    input.action === 'READY'
      ? 'READY'
      : input.action === 'START'
        ? 'IN_PROGRESS'
        : input.action === 'COMPLETE'
          ? 'COMPLETED'
          : input.action === 'CANCEL'
            ? 'CANCELLED'
            : 'INTERRUPTED';
  if (trip.status === 'COMPLETED' || trip.status === 'CANCELLED') {
    throw transportationError(
      409,
      'trip_closed',
      'A completed or cancelled trip cannot be changed',
    );
  }
  if (input.action === 'START' && trip.status !== 'READY' && trip.status !== 'PLANNED') {
    throw transportationError(
      409,
      'invalid_trip_status',
      'The trip cannot start from its current status',
    );
  }
  if (input.action === 'READY' && trip.status !== 'PLANNED') {
    throw transportationError(
      409,
      'invalid_trip_status',
      'Only a planned trip can be marked ready',
    );
  }
  if (input.action === 'COMPLETE' && trip.status !== 'IN_PROGRESS') {
    throw transportationError(
      409,
      'invalid_trip_status',
      'Only an in-progress trip can be completed',
    );
  }
  if (input.action === 'INTERRUPT' && trip.status !== 'IN_PROGRESS' && trip.status !== 'READY') {
    throw transportationError(
      409,
      'invalid_trip_status',
      'The trip cannot be interrupted from its current status',
    );
  }

  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const updated = await tx.transportationTrip.update({
        where: { id: trip.id },
        data: {
          status: nextStatus,
          actualStart: input.action === 'START' ? now : trip.actualStart,
          actualEnd:
            input.action === 'COMPLETE' || input.action === 'INTERRUPT' || input.action === 'CANCEL'
              ? now
              : trip.actualEnd,
          cancellationReason: input.action === 'CANCEL' ? input.reason : trip.cancellationReason,
          notes: input.reason ? [trip.notes, input.reason].filter(Boolean).join('\n') : trip.notes,
          version: { increment: 1 },
          updatedBy: context.user.id,
        },
      });
      await recordTransportationAudit(tx, {
        context,
        branchId: trip.branchId,
        action: TRANSPORTATION_AUDIT_ACTIONS.tripStatusChanged,
        entityType: 'transportation_trip',
        entityId: trip.id,
        details: { from: trip.status, to: nextStatus, reason: input.reason ?? null },
      });
      return updated;
    }),
  );
}

export async function recordMovement(context: AuthContext, tripId: string, input: MovementInput) {
  assertMovementPermission(context);
  const trip = await getTrip(context, tripId);
  if (trip.status !== 'IN_PROGRESS' && trip.status !== 'READY') {
    throw transportationError(
      409,
      'trip_not_active',
      'Movement can only be recorded for an active trip',
    );
  }
  const tripStudent = trip.students.find((student) => student.id === input.tripStudentId);
  if (!tripStudent) {
    throw transportationError(
      404,
      'trip_student_not_found',
      'Student is not assigned to this trip',
    );
  }
  if (input.version !== undefined && input.version !== tripStudent.version) {
    throw transportationError(409, 'stale_movement', 'The student movement record has changed');
  }
  if (input.eventType === 'EXPECTED') {
    throw transportationError(
      400,
      'invalid_movement_event',
      'Expected movement is created with the trip',
    );
  }
  const from = tripStudent.status;
  const allowed: Record<string, string[]> = {
    BOARDED: ['EXPECTED'],
    DROPPED_OFF: ['BOARDED'],
    NOT_BOARDED: ['EXPECTED'],
    ABSENT: ['EXPECTED'],
    ALTERNATIVE_ARRANGEMENT: ['EXPECTED'],
    EXCEPTION: ['EXPECTED', 'BOARDED', 'NOT_BOARDED', 'ABSENT', 'ALTERNATIVE_ARRANGEMENT'],
  };
  if (!allowed[input.eventType]?.includes(from)) {
    throw transportationError(
      409,
      'invalid_movement_sequence',
      `Cannot record ${input.eventType} after ${from}`,
    );
  }
  if (input.eventType === 'EXCEPTION' && !input.notes) {
    throw transportationError(
      400,
      'movement_notes_required',
      'An explanation is required for an exception',
    );
  }
  const eventAt = input.eventAt ?? new Date();
  const data: Record<string, unknown> = {
    status: input.eventType,
    notes: input.notes ?? tripStudent.notes,
    version: { increment: 1 },
  };
  if (input.eventType === 'BOARDED') data.boardedAt = eventAt;
  if (input.eventType === 'DROPPED_OFF') data.droppedOffAt = eventAt;

  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const updated = await tx.transportationTripStudent.updateMany({
        where: {
          id: tripStudent.id,
          organizationId: context.user.organizationId,
          version: tripStudent.version,
        },
        data,
      });
      if (updated.count === 0) {
        throw transportationError(409, 'stale_movement', 'The student movement record has changed');
      }
      const event = await tx.transportationMovementEvent.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: trip.branchId,
          tripId: trip.id,
          tripStudentId: tripStudent.id,
          eventType: input.eventType,
          eventAt,
          stopId: input.stopId ?? null,
          recordedBy: context.user.id,
          notes: input.notes ?? null,
        },
      });
      if (['NOT_BOARDED', 'ABSENT', 'EXCEPTION'].includes(input.eventType)) {
        await notifyTransportationGuardians(tx, {
          organizationId: context.user.organizationId,
          branchId: trip.branchId,
          studentId: tripStudent.studentId,
          studentNameEn: tripStudent.student.personProfile.nameEn,
          studentNameAr: tripStudent.student.personProfile.nameAr,
          type: `TRANSPORT_${input.eventType}`,
          titleEn: `Transportation ${input.eventType.toLowerCase().replace('_', ' ')}`,
          titleAr: 'تحديث حالة النقل',
          bodyEn: `${tripStudent.student.personProfile.nameEn} was recorded as ${input.eventType.toLowerCase().replace('_', ' ')} on ${trip.serviceDate.toISOString().slice(0, 10)}.`,
          bodyAr: `${tripStudent.student.personProfile.nameAr || tripStudent.student.personProfile.nameEn} تم تسجيل حالته في النقل بتاريخ ${trip.serviceDate.toISOString().slice(0, 10)}.`,
          entityType: 'TransportationTripStudent',
          entityId: tripStudent.id,
          dedupeKey: `transport:movement:${event.id}`,
        });
      }
      await recordTransportationAudit(tx, {
        context,
        branchId: trip.branchId,
        action: TRANSPORTATION_AUDIT_ACTIONS.tripMovementRecorded,
        entityType: 'transportation_trip_student',
        entityId: tripStudent.id,
        details: { eventType: input.eventType, from, to: input.eventType },
      });
      return event;
    }),
  );
}

export async function getTripReconciliation(context: AuthContext, tripId: string) {
  const trip = await getTrip(context, tripId);
  const counts = Object.fromEntries(
    TRANSPORTATION_TRIP_STUDENT_STATUSES.map((status) => [
      status,
      trip.students.filter((student) => student.status === status).length,
    ]),
  );
  return {
    tripId: trip.id,
    status: trip.status,
    counts,
    unresolved: trip.students
      .filter((student) => student.status === 'EXPECTED' || student.status === 'BOARDED')
      .map((student) => ({
        tripStudentId: student.id,
        studentId: student.studentId,
        studentNumber: student.student.studentNumber,
        nameEn: student.student.personProfile.nameEn,
        nameAr: student.student.personProfile.nameAr,
        status: student.status,
        boardedAt: student.boardedAt,
      })),
  };
}
