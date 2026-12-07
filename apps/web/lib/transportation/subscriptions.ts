import 'server-only';
import type { z } from 'zod';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import type { AuthContext } from '../security/session';
import {
  TRANSPORTATION_AUDIT_ACTIONS,
  TRANSPORTATION_PERMISSIONS,
  type TransportationServicePeriod,
} from './constants';
import type { subscriptionActionSchema, subscriptionSchema } from './schemas';
import {
  accessibleBranchIds,
  activeSubscriptionCount,
  assertRouteCapacity,
  dateOnly,
  dateRangeFilter,
  recordTransportationAudit,
  requireBranch,
  requireEnabledSetting,
  servicePeriodsFor,
  subscriptionCoversPeriod,
  transportationError,
  type TransportationClient,
} from './shared';

type SubscriptionInput = z.infer<typeof subscriptionSchema>;
type SubscriptionActionInput = z.infer<typeof subscriptionActionSchema>;

function assertManage(context: AuthContext) {
  if (!hasPermission(context, TRANSPORTATION_PERMISSIONS.subscriptionsManage)) {
    throw transportationError(403, 'forbidden', 'You cannot manage transportation subscriptions');
  }
}

function assertApprove(context: AuthContext) {
  if (!hasPermission(context, TRANSPORTATION_PERMISSIONS.subscriptionsApprove)) {
    throw transportationError(403, 'forbidden', 'You cannot approve transportation subscriptions');
  }
}

async function validateStudentAndRoute(
  context: AuthContext,
  input: {
    branchId: string;
    studentId: string;
    academicYearId: string;
    routeId: string;
    pickupStopId: string;
    dropoffStopId: string;
    servicePeriod: TransportationServicePeriod;
    startDate: Date;
    endDate: Date;
    requireActiveEnrollment: boolean;
  },
) {
  const student = await withSqliteRetry(() =>
    prisma.student.findFirst({
      where: {
        id: input.studentId,
        organizationId: context.user.organizationId,
        branchId: input.branchId,
      },
      include: { personProfile: true },
    }),
  );
  if (!student) {
    throw transportationError(404, 'student_not_found', 'Student was not found in this branch');
  }
  if (input.requireActiveEnrollment) {
    const enrollment = await withSqliteRetry(() =>
      prisma.studentEnrollment.findFirst({
        where: {
          organizationId: context.user.organizationId,
          studentId: student.id,
          branchId: input.branchId,
          academicYearId: input.academicYearId,
          status: 'ACTIVE',
          enrollmentDate: { lte: input.endDate },
        },
      }),
    );
    if (!enrollment) {
      throw transportationError(
        409,
        'active_enrollment_required',
        'An active enrollment is required for this academic year',
      );
    }
  }
  const route = await withSqliteRetry(() =>
    prisma.transportationRoute.findFirst({
      where: {
        id: input.routeId,
        organizationId: context.user.organizationId,
        branchId: input.branchId,
        academicYearId: input.academicYearId,
      },
      include: { stops: true, defaultVehicle: true },
    }),
  );
  if (!route) throw transportationError(404, 'route_not_found', 'Route was not found');
  if (route.status !== 'ACTIVE') {
    throw transportationError(409, 'route_not_active', 'Only an active route can be assigned');
  }
  if (
    route.direction !== 'BOTH' &&
    route.direction !== input.servicePeriod &&
    input.servicePeriod !== 'BOTH'
  ) {
    throw transportationError(
      409,
      'route_direction_mismatch',
      'Route direction does not match the service period',
    );
  }
  const pickup = route.stops.find((stop) => stop.id === input.pickupStopId && stop.isActive);
  const dropoff = route.stops.find((stop) => stop.id === input.dropoffStopId && stop.isActive);
  if (!pickup || !dropoff) {
    throw transportationError(
      409,
      'stop_not_on_route',
      'Pickup and drop-off stops must belong to the route',
    );
  }
  if (pickup.sequence >= dropoff.sequence) {
    throw transportationError(
      400,
      'invalid_stop_order',
      'Drop-off stop must follow the pickup stop',
    );
  }
  return { student, route };
}

async function assertNoConflictingSubscription(
  context: AuthContext,
  input: {
    studentId: string;
    academicYearId: string;
    servicePeriod: TransportationServicePeriod;
    startDate: Date;
    endDate: Date;
    excludeId?: string;
  },
) {
  const conflicting = await withSqliteRetry(() =>
    prisma.transportationSubscription.findFirst({
      where: {
        organizationId: context.user.organizationId,
        studentId: input.studentId,
        academicYearId: input.academicYearId,
        status: { in: ['PENDING_APPROVAL', 'ACTIVE', 'SUSPENDED'] },
        startDate: { lt: input.endDate },
        endDate: { gt: input.startDate },
        servicePeriod:
          input.servicePeriod === 'BOTH'
            ? { in: ['MORNING', 'AFTERNOON', 'BOTH'] }
            : { in: [input.servicePeriod, 'BOTH'] },
        ...(input.excludeId ? { id: { not: input.excludeId } } : {}),
      },
    }),
  );
  if (conflicting) {
    throw transportationError(
      409,
      'conflicting_subscription',
      'The student already has an overlapping transportation subscription',
      { subscriptionId: conflicting.id },
    );
  }
}

async function addHistory(
  context: AuthContext,
  client: TransportationClient,
  input: {
    subscriptionId: string;
    branchId: string;
    action: string;
    fromStatus?: string | null;
    toStatus?: string | null;
    details?: Record<string, unknown>;
  },
) {
  await client.transportationSubscriptionHistory.create({
    data: {
      organizationId: context.user.organizationId,
      branchId: input.branchId,
      subscriptionId: input.subscriptionId,
      action: input.action,
      fromStatus: input.fromStatus ?? null,
      toStatus: input.toStatus ?? null,
      details: input.details ? JSON.stringify(input.details) : null,
      changedBy: context.user.id,
    },
  });
}

export async function listSubscriptions(
  context: AuthContext,
  query: {
    branchId?: string;
    academicYearId?: string;
    routeId?: string;
    studentId?: string;
    status?: string;
    from?: string;
    to?: string;
  } = {},
) {
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  return withSqliteRetry(() =>
    prisma.transportationSubscription.findMany({
      where: {
        organizationId: context.user.organizationId,
        branchId: { in: branchIds },
        ...(query.academicYearId ? { academicYearId: query.academicYearId } : {}),
        ...(query.routeId ? { routeId: query.routeId } : {}),
        ...(query.studentId ? { studentId: query.studentId } : {}),
        ...(query.status ? { status: query.status } : {}),
        ...(query.from || query.to ? { startDate: dateRangeFilter(query.from, query.to) } : {}),
      },
      include: {
        student: { include: { personProfile: true } },
        route: true,
        pickupStop: true,
        dropoffStop: true,
        academicYear: true,
        branch: true,
      },
      orderBy: [{ status: 'asc' }, { startDate: 'desc' }],
      take: 300,
    }),
  );
}

export async function getSubscription(context: AuthContext, subscriptionId: string) {
  const subscription = await withSqliteRetry(() =>
    prisma.transportationSubscription.findFirst({
      where: { id: subscriptionId, organizationId: context.user.organizationId },
      include: {
        student: { include: { personProfile: true } },
        route: { include: { stops: { orderBy: { sequence: 'asc' } } } },
        pickupStop: true,
        dropoffStop: true,
        academicYear: true,
        branch: true,
        history: { orderBy: { createdAt: 'desc' } },
        charges: { orderBy: { createdAt: 'desc' } },
      },
    }),
  );
  if (!subscription) {
    throw transportationError(
      404,
      'subscription_not_found',
      'Transportation subscription was not found',
    );
  }
  await requireBranch(context, subscription.branchId);
  return subscription;
}

export async function createSubscription(context: AuthContext, input: SubscriptionInput) {
  assertManage(context);
  await requireBranch(context, input.branchId);
  const startDate = dateOnly(input.startDate);
  const endDate = dateOnly(input.endDate);
  if (endDate <= startDate) {
    throw transportationError(
      400,
      'invalid_subscription_period',
      'End date must be after start date',
    );
  }
  const setting = await requireEnabledSetting(context, input.branchId, input.academicYearId);
  if (!setting.allowStudentSubscriptions) {
    throw transportationError(
      409,
      'student_subscriptions_disabled',
      'Student subscriptions are disabled',
    );
  }
  const year = await withSqliteRetry(() =>
    prisma.academicYear.findFirst({
      where: { id: input.academicYearId, organizationId: context.user.organizationId },
    }),
  );
  if (!year)
    throw transportationError(404, 'academic_year_not_found', 'Academic year was not found');
  if (startDate < dateOnly(year.startsOn) || endDate > dateOnly(year.endsOn)) {
    throw transportationError(
      409,
      'outside_academic_year',
      'Subscription dates must fall within the academic year',
    );
  }
  const { student, route } = await validateStudentAndRoute(context, {
    ...input,
    startDate,
    endDate,
    requireActiveEnrollment: setting.requireActiveEnrollment,
  });
  await assertNoConflictingSubscription(context, {
    studentId: student.id,
    academicYearId: input.academicYearId,
    servicePeriod: input.servicePeriod,
    startDate,
    endDate,
  });
  await assertRouteCapacity(prisma, {
    organizationId: context.user.organizationId,
    branchId: input.branchId,
    routeId: route.id,
    serviceDate: startDate,
    servicePeriods: servicePeriodsFor(input.servicePeriod),
    additional: 1,
  });
  const autoApprove = !setting.requireApproval;
  const status = autoApprove ? 'ACTIVE' : 'PENDING_APPROVAL';
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const subscription = await tx.transportationSubscription.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          studentId: student.id,
          academicYearId: input.academicYearId,
          routeId: route.id,
          pickupStopId: input.pickupStopId,
          dropoffStopId: input.dropoffStopId,
          servicePeriod: input.servicePeriod,
          startDate,
          endDate,
          status,
          approvedBy: autoApprove ? context.user.id : null,
          approvedAt: autoApprove ? new Date() : null,
          exceptionReason: input.exceptionReason ?? null,
          notes: input.notes ?? null,
          createdBy: context.user.id,
        },
      });
      await addHistory(context, tx, {
        subscriptionId: subscription.id,
        branchId: subscription.branchId,
        action: 'CREATED',
        toStatus: status,
        details: { routeId: route.id, servicePeriod: input.servicePeriod },
      });
      await recordTransportationAudit(tx, {
        context,
        branchId: subscription.branchId,
        action: TRANSPORTATION_AUDIT_ACTIONS.subscriptionCreated,
        entityType: 'transportation_subscription',
        entityId: subscription.id,
        details: { studentId: student.id, status },
      });
      return subscription;
    }),
  );
}

export async function actOnSubscription(
  context: AuthContext,
  subscriptionId: string,
  input: SubscriptionActionInput,
) {
  const existing = await getSubscription(context, subscriptionId);
  if (input.action === 'APPROVE') assertApprove(context);
  else assertManage(context);
  if (input.action === 'APPROVE' && existing.status !== 'PENDING_APPROVAL') {
    throw transportationError(
      409,
      'invalid_subscription_status',
      'Only a pending subscription can be approved',
    );
  }
  if (input.action === 'SUSPEND' && existing.status !== 'ACTIVE') {
    throw transportationError(
      409,
      'invalid_subscription_status',
      'Only an active subscription can be suspended',
    );
  }
  if (input.action === 'RESUME' && existing.status !== 'SUSPENDED') {
    throw transportationError(
      409,
      'invalid_subscription_status',
      'Only a suspended subscription can be resumed',
    );
  }
  if (input.action === 'CANCEL' && existing.status === 'CANCELLED') {
    throw transportationError(
      409,
      'invalid_subscription_status',
      'Subscription is already cancelled',
    );
  }

  const setting = await requireEnabledSetting(context, existing.branchId, existing.academicYearId);
  let routeId = existing.routeId;
  let pickupStopId = existing.pickupStopId;
  let dropoffStopId = existing.dropoffStopId;
  if (input.action === 'CHANGE_ROUTE') {
    if (!setting.allowRouteChanges) {
      throw transportationError(
        409,
        'route_changes_disabled',
        'Route changes are disabled by policy',
      );
    }
    if (!input.routeId || !input.pickupStopId || !input.dropoffStopId) {
      throw transportationError(
        400,
        'route_change_details_required',
        'Route, pickup, and drop-off are required',
      );
    }
    routeId = input.routeId;
    pickupStopId = input.pickupStopId;
    dropoffStopId = input.dropoffStopId;
    await validateStudentAndRoute(context, {
      branchId: existing.branchId,
      studentId: existing.studentId,
      academicYearId: existing.academicYearId,
      routeId,
      pickupStopId,
      dropoffStopId,
      servicePeriod: existing.servicePeriod as TransportationServicePeriod,
      startDate: existing.startDate,
      endDate: existing.endDate,
      requireActiveEnrollment: setting.requireActiveEnrollment,
    });
  }
  if (input.action === 'APPROVE' || input.action === 'RESUME' || input.action === 'CHANGE_ROUTE') {
    await assertRouteCapacity(prisma, {
      organizationId: context.user.organizationId,
      branchId: existing.branchId,
      routeId,
      serviceDate: existing.startDate,
      servicePeriods: servicePeriodsFor(existing.servicePeriod),
      excludeSubscriptionId: existing.id,
      additional: 1,
    });
  }

  const nextStatus =
    input.action === 'APPROVE'
      ? 'ACTIVE'
      : input.action === 'SUSPEND'
        ? 'SUSPENDED'
        : input.action === 'RESUME'
          ? 'ACTIVE'
          : input.action === 'CANCEL'
            ? 'CANCELLED'
            : existing.status;

  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const subscription = await tx.transportationSubscription.update({
        where: { id: existing.id },
        data: {
          status: nextStatus,
          routeId,
          pickupStopId,
          dropoffStopId,
          endDate: input.endDate ? dateOnly(input.endDate) : existing.endDate,
          approvedBy:
            input.action === 'APPROVE' || input.action === 'RESUME'
              ? context.user.id
              : existing.approvedBy,
          approvedAt:
            input.action === 'APPROVE' || input.action === 'RESUME'
              ? new Date()
              : existing.approvedAt,
          suspensionReason: input.action === 'SUSPEND' ? input.reason : null,
          cancellationReason:
            input.action === 'CANCEL' ? input.reason : existing.cancellationReason,
          version: { increment: 1 },
          updatedBy: context.user.id,
        },
      });
      await addHistory(context, tx, {
        subscriptionId: subscription.id,
        branchId: subscription.branchId,
        action: input.action,
        fromStatus: existing.status,
        toStatus: nextStatus,
        details: { reason: input.reason, routeId, pickupStopId, dropoffStopId },
      });
      await recordTransportationAudit(tx, {
        context,
        branchId: subscription.branchId,
        action:
          input.action === 'APPROVE'
            ? TRANSPORTATION_AUDIT_ACTIONS.subscriptionApproved
            : input.action === 'CHANGE_ROUTE'
              ? TRANSPORTATION_AUDIT_ACTIONS.subscriptionChanged
              : TRANSPORTATION_AUDIT_ACTIONS.subscriptionStatusChanged,
        entityType: 'transportation_subscription',
        entityId: subscription.id,
        details: { action: input.action, reason: input.reason, status: nextStatus },
      });
      return subscription;
    }),
  );
}

export async function getSubscriptionAllocationSummary(
  context: AuthContext,
  query: { branchId: string; routeId: string; date?: string; period: 'MORNING' | 'AFTERNOON' },
) {
  await requireBranch(context, query.branchId);
  const serviceDate = dateOnly(query.date ?? new Date());
  const [active, capacity] = await Promise.all([
    activeSubscriptionCount(prisma, {
      organizationId: context.user.organizationId,
      routeId: query.routeId,
      serviceDate,
      servicePeriod: query.period,
    }),
    prisma.transportationRoute.findFirst({
      where: { id: query.routeId, organizationId: context.user.organizationId },
      include: { defaultVehicle: true },
    }),
  ]);
  const configured = capacity?.defaultVehicle?.passengerCapacity ?? 0;
  return { active, capacity: configured, available: Math.max(0, configured - active) };
}

export function subscriptionCoversTrip(
  subscriptionPeriod: string,
  tripPeriod: TransportationServicePeriod,
) {
  return subscriptionCoversPeriod(subscriptionPeriod, tripPeriod);
}
