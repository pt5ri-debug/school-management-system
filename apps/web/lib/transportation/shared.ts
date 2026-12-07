import 'server-only';
import type { Prisma, PrismaClient } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { recordAuditEvent } from '../audit';
import { withSqliteRetry } from '../sqlite-retry';
import { assertBranchAccess } from '../security/authorization';
import { SecurityError } from '../security/errors';
import type { AuthContext } from '../security/session';
import type { TransportationServicePeriod } from './constants';

export type TransportationClient = Prisma.TransactionClient | PrismaClient;

export function transportationError(
  status: number,
  code: string,
  message: string,
  details?: unknown,
): SecurityError {
  return new SecurityError(status, code, message, details);
}

export async function requireBranch(context: AuthContext, branchId: string): Promise<void> {
  await assertBranchAccess(context, branchId);
}

export async function accessibleBranchIds(context: AuthContext): Promise<string[]> {
  if (context.allBranches) {
    const branches = await withSqliteRetry(() =>
      prisma.branch.findMany({
        where: { organizationId: context.user.organizationId, isActive: true },
        select: { id: true },
      }),
    );
    return branches.map((branch) => branch.id);
  }
  return [...context.branchIds];
}

export function dateOnly(value: Date | string): Date {
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) {
    throw transportationError(400, 'invalid_date', 'A valid date is required');
  }
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86_400_000);
}

export function dateRangeFilter(from?: string, to?: string): Prisma.DateTimeFilter | undefined {
  const filter: Prisma.DateTimeFilter = {};
  if (from) filter.gte = dateOnly(from);
  if (to) filter.lte = addDays(dateOnly(to), 1);
  return Object.keys(filter).length > 0 ? filter : undefined;
}

export function pageParams(page?: number, pageSize?: number) {
  const safePage = Math.max(1, page ?? 1);
  const safePageSize = Math.min(100, Math.max(1, pageSize ?? 25));
  return {
    skip: (safePage - 1) * safePageSize,
    take: safePageSize,
    page: safePage,
    pageSize: safePageSize,
  };
}

export function parseCsvNumbers(value: string): number[] {
  return [
    ...new Set(
      value
        .split(',')
        .map((part) => Number(part.trim()))
        .filter((part) => Number.isInteger(part) && part >= 0 && part <= 6),
    ),
  ];
}

export function servicePeriodsFor(period: string): Array<'MORNING' | 'AFTERNOON'> {
  if (period === 'BOTH') return ['MORNING', 'AFTERNOON'];
  if (period === 'MORNING' || period === 'AFTERNOON') return [period];
  throw transportationError(400, 'invalid_service_period', 'A valid service period is required');
}

export function subscriptionCoversPeriod(
  subscriptionPeriod: string,
  tripPeriod: TransportationServicePeriod,
): boolean {
  return (
    subscriptionPeriod === 'BOTH' ||
    subscriptionPeriod === tripPeriod ||
    (tripPeriod === 'BOTH' && subscriptionPeriod !== 'BOTH')
  );
}

export function timeOnDate(date: Date, time: string): Date {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  if (!match) {
    throw transportationError(400, 'invalid_time', 'Time must use HH:MM in 24-hour format');
  }
  const result = new Date(date);
  result.setUTCHours(Number(match[1]), Number(match[2]), 0, 0);
  return result;
}

export async function getSetting(
  client: TransportationClient,
  organizationId: string,
  branchId: string,
  academicYearId: string,
) {
  return client.transportationSetting.findFirst({
    where: { organizationId, branchId, academicYearId },
  });
}

export async function requireEnabledSetting(
  context: AuthContext,
  branchId: string,
  academicYearId: string,
) {
  const setting = await withSqliteRetry(() =>
    getSetting(prisma, context.user.organizationId, branchId, academicYearId),
  );
  if (!setting?.isEnabled) {
    throw transportationError(
      409,
      'transportation_disabled',
      'Transportation service is not enabled for this branch and academic year',
    );
  }
  return setting;
}

export async function resolveAcademicYear(context: AuthContext, academicYearId?: string) {
  const year = academicYearId
    ? await withSqliteRetry(() =>
        prisma.academicYear.findFirst({
          where: { id: academicYearId, organizationId: context.user.organizationId },
        }),
      )
    : await withSqliteRetry(() =>
        prisma.academicYear.findFirst({
          where: { organizationId: context.user.organizationId, isActive: true },
          orderBy: { startsOn: 'desc' },
        }),
      );
  if (!year)
    throw transportationError(404, 'academic_year_not_found', 'Academic year was not found');
  return year;
}

export async function nextTransportationNumber(
  client: TransportationClient,
  input: { organizationId: string; branchId: string; prefix: string },
): Promise<string> {
  const key = `transportation:${input.branchId}:${input.prefix}`;
  await client.numberSequence.upsert({
    where: { organizationId_key: { organizationId: input.organizationId, key } },
    create: { organizationId: input.organizationId, key, nextValue: 1 },
    update: {},
  });
  const updated = await client.numberSequence.update({
    where: { organizationId_key: { organizationId: input.organizationId, key } },
    data: { nextValue: { increment: 1 } },
  });
  return `${input.prefix}-${String(updated.nextValue - 1).padStart(5, '0')}`;
}

export async function recordTransportationAudit(
  client: TransportationClient,
  input: {
    context: AuthContext;
    branchId: string | null;
    action: string;
    entityType: string;
    entityId: string;
    details?: Record<string, unknown>;
  },
): Promise<void> {
  await recordAuditEvent(client, {
    organizationId: input.context.user.organizationId,
    branchId: input.branchId,
    actorType: 'user',
    actorId: input.context.user.id,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId,
    details: input.details ?? null,
  });
}

export async function getVehicle(
  context: AuthContext,
  vehicleId: string,
  client: TransportationClient = prisma,
) {
  const vehicle = await client.transportationVehicle.findFirst({
    where: { id: vehicleId, organizationId: context.user.organizationId },
  });
  if (!vehicle) throw transportationError(404, 'vehicle_not_found', 'Vehicle was not found');
  await requireBranch(context, vehicle.branchId);
  return vehicle;
}

export async function assertVehicleAssignable(
  client: TransportationClient,
  input: {
    organizationId: string;
    branchId: string;
    vehicleId: string;
    serviceDate: Date;
    servicePeriod?: 'MORNING' | 'AFTERNOON';
    excludeTripId?: string;
  },
) {
  const vehicle = await client.transportationVehicle.findFirst({
    where: {
      id: input.vehicleId,
      organizationId: input.organizationId,
      branchId: input.branchId,
    },
  });
  if (!vehicle) throw transportationError(404, 'vehicle_not_found', 'Vehicle was not found');
  if (vehicle.status !== 'ACTIVE') {
    throw transportationError(
      409,
      'vehicle_not_available',
      'Only an active vehicle can be assigned to a trip',
      { status: vehicle.status },
    );
  }
  const maintenance = await client.transportationVehicleMaintenance.findFirst({
    where: {
      organizationId: input.organizationId,
      vehicleId: input.vehicleId,
      status: { in: ['SCHEDULED', 'IN_PROGRESS'] },
      unavailableFrom: { lte: input.serviceDate },
      unavailableTo: { gte: input.serviceDate },
    },
  });
  if (maintenance) {
    throw transportationError(
      409,
      'vehicle_unavailable_for_maintenance',
      'The vehicle is unavailable for maintenance on the requested date',
    );
  }
  if (input.servicePeriod) {
    const conflict = await client.transportationTrip.findFirst({
      where: {
        organizationId: input.organizationId,
        vehicleId: input.vehicleId,
        serviceDate: input.serviceDate,
        servicePeriod: input.servicePeriod,
        status: { notIn: ['CANCELLED'] },
        ...(input.excludeTripId ? { id: { not: input.excludeTripId } } : {}),
      },
    });
    if (conflict) {
      throw transportationError(
        409,
        'vehicle_trip_conflict',
        'The vehicle is already assigned to another trip for this date and period',
        { tripId: conflict.id },
      );
    }
  }
  return vehicle;
}

export async function assertDriverAssignable(
  client: TransportationClient,
  input: {
    organizationId: string;
    branchId: string;
    driverId: string;
    serviceDate: Date;
  },
) {
  const driver = await client.transportationStaff.findFirst({
    where: {
      id: input.driverId,
      organizationId: input.organizationId,
      branchId: input.branchId,
      staffType: 'DRIVER',
    },
    include: { user: { select: { isActive: true } } },
  });
  if (!driver) throw transportationError(404, 'driver_not_found', 'Driver was not found');
  if (driver.status !== 'ACTIVE' || !driver.user.isActive) {
    throw transportationError(409, 'driver_not_active', 'Only an active driver can be assigned');
  }
  if (!driver.licenseNumber || !driver.licenseExpiry) {
    throw transportationError(409, 'driver_license_missing', 'Driver license details are required');
  }
  if (dateOnly(driver.licenseExpiry) < dateOnly(input.serviceDate)) {
    throw transportationError(409, 'driver_license_expired', 'Driver license has expired');
  }
  return driver;
}

export async function assertSupervisorAssignable(
  client: TransportationClient,
  input: {
    organizationId: string;
    branchId: string;
    supervisorId: string;
  },
) {
  const supervisor = await client.transportationStaff.findFirst({
    where: {
      id: input.supervisorId,
      organizationId: input.organizationId,
      branchId: input.branchId,
      staffType: 'SUPERVISOR',
    },
    include: { user: { select: { isActive: true } } },
  });
  if (!supervisor)
    throw transportationError(404, 'supervisor_not_found', 'Supervisor was not found');
  if (supervisor.status !== 'ACTIVE' || !supervisor.user.isActive) {
    throw transportationError(
      409,
      'supervisor_not_active',
      'Only an active supervisor can be assigned',
    );
  }
  return supervisor;
}

export async function activeSubscriptionCount(
  client: TransportationClient,
  input: {
    organizationId: string;
    routeId: string;
    serviceDate: Date;
    servicePeriod: 'MORNING' | 'AFTERNOON';
    excludeSubscriptionId?: string;
  },
): Promise<number> {
  return client.transportationSubscription.count({
    where: {
      organizationId: input.organizationId,
      routeId: input.routeId,
      status: 'ACTIVE',
      startDate: { lte: input.serviceDate },
      endDate: { gte: input.serviceDate },
      servicePeriod: { in: ['BOTH', input.servicePeriod] },
      ...(input.excludeSubscriptionId ? { id: { not: input.excludeSubscriptionId } } : {}),
    },
  });
}

export async function assertRouteCapacity(
  client: TransportationClient,
  input: {
    organizationId: string;
    branchId: string;
    routeId: string;
    serviceDate: Date;
    servicePeriods: Array<'MORNING' | 'AFTERNOON'>;
    additional?: number;
    excludeSubscriptionId?: string;
  },
) {
  const route = await client.transportationRoute.findFirst({
    where: { id: input.routeId, organizationId: input.organizationId, branchId: input.branchId },
    include: { defaultVehicle: true },
  });
  if (!route) throw transportationError(404, 'route_not_found', 'Route was not found');
  const setting = await getSetting(
    client,
    input.organizationId,
    input.branchId,
    route.academicYearId,
  );
  const capacity =
    setting?.maxPassengersPerVehicle && setting.maxPassengersPerVehicle > 0
      ? Math.min(
          setting.maxPassengersPerVehicle,
          route.defaultVehicle?.passengerCapacity ?? Infinity,
        )
      : (route.defaultVehicle?.passengerCapacity ?? 0);
  if (!Number.isFinite(capacity) || capacity <= 0) {
    throw transportationError(
      409,
      'vehicle_capacity_not_configured',
      'A route vehicle with passenger capacity is required before allocation',
    );
  }
  for (const period of input.servicePeriods) {
    const current = await activeSubscriptionCount(client, {
      organizationId: input.organizationId,
      routeId: input.routeId,
      serviceDate: input.serviceDate,
      servicePeriod: period,
      excludeSubscriptionId: input.excludeSubscriptionId,
    });
    if (current + (input.additional ?? 1) > capacity) {
      throw transportationError(
        409,
        'vehicle_capacity_exceeded',
        'Vehicle passenger capacity would be exceeded',
        { period, capacity, current, additional: input.additional ?? 1 },
      );
    }
  }
  return { route, capacity };
}
