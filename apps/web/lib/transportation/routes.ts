import 'server-only';
import type { z } from 'zod';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import type { AuthContext } from '../security/session';
import { TRANSPORTATION_AUDIT_ACTIONS, TRANSPORTATION_PERMISSIONS } from './constants';
import type { routeSchema, routeUpdateSchema, stopsReplaceSchema } from './schemas';
import {
  accessibleBranchIds,
  assertDriverAssignable,
  assertSupervisorAssignable,
  assertVehicleAssignable,
  dateOnly,
  recordTransportationAudit,
  requireBranch,
  transportationError,
} from './shared';

type RouteInput = z.infer<typeof routeSchema>;
type RouteUpdateInput = z.infer<typeof routeUpdateSchema>;
type StopsReplaceInput = z.infer<typeof stopsReplaceSchema>;

function assertManage(context: AuthContext) {
  if (!hasPermission(context, TRANSPORTATION_PERMISSIONS.routesManage)) {
    throw transportationError(403, 'forbidden', 'You cannot manage transportation routes');
  }
}

async function validateRouteAssignments(
  context: AuthContext,
  input: {
    branchId: string;
    vehicleId?: string | null;
    driverId?: string | null;
    supervisorId?: string | null;
    serviceDate?: Date;
  },
) {
  if (input.vehicleId) {
    await assertVehicleAssignable(prisma, {
      organizationId: context.user.organizationId,
      branchId: input.branchId,
      vehicleId: input.vehicleId,
      serviceDate: input.serviceDate ?? dateOnly(new Date()),
    });
  }
  if (input.driverId) {
    await assertDriverAssignable(prisma, {
      organizationId: context.user.organizationId,
      branchId: input.branchId,
      driverId: input.driverId,
      serviceDate: input.serviceDate ?? dateOnly(new Date()),
    });
  }
  if (input.supervisorId) {
    await assertSupervisorAssignable(prisma, {
      organizationId: context.user.organizationId,
      branchId: input.branchId,
      supervisorId: input.supervisorId,
    });
  }
}

export async function listRoutes(
  context: AuthContext,
  query: { branchId?: string; academicYearId?: string; status?: string } = {},
) {
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  return withSqliteRetry(() =>
    prisma.transportationRoute.findMany({
      where: {
        organizationId: context.user.organizationId,
        branchId: { in: branchIds },
        ...(query.academicYearId ? { academicYearId: query.academicYearId } : {}),
        ...(query.status ? { status: query.status } : {}),
      },
      include: {
        branch: true,
        academicYear: true,
        defaultVehicle: true,
        defaultDriver: { include: { user: { select: { nameEn: true, nameAr: true } } } },
        defaultSupervisor: { include: { user: { select: { nameEn: true, nameAr: true } } } },
        stops: { where: { isActive: true }, orderBy: { sequence: 'asc' } },
        _count: { select: { subscriptions: true, trips: true } },
      },
      orderBy: [{ branchId: 'asc' }, { code: 'asc' }],
    }),
  );
}

export async function getRoute(context: AuthContext, routeId: string) {
  const route = await withSqliteRetry(() =>
    prisma.transportationRoute.findFirst({
      where: { id: routeId, organizationId: context.user.organizationId },
      include: {
        branch: true,
        academicYear: true,
        defaultVehicle: true,
        defaultDriver: { include: { user: true } },
        defaultSupervisor: { include: { user: true } },
        stops: { orderBy: { sequence: 'asc' } },
        subscriptions: {
          where: { status: 'ACTIVE' },
          include: {
            student: { include: { personProfile: true } },
            pickupStop: true,
            dropoffStop: true,
          },
          orderBy: { startDate: 'asc' },
        },
        trips: { orderBy: { serviceDate: 'desc' }, take: 20 },
      },
    }),
  );
  if (!route) throw transportationError(404, 'route_not_found', 'Route was not found');
  await requireBranch(context, route.branchId);
  return route;
}

export async function createRoute(context: AuthContext, input: RouteInput) {
  assertManage(context);
  await requireBranch(context, input.branchId);
  const year = await withSqliteRetry(() =>
    prisma.academicYear.findFirst({
      where: { id: input.academicYearId, organizationId: context.user.organizationId },
    }),
  );
  if (!year)
    throw transportationError(404, 'academic_year_not_found', 'Academic year was not found');
  await validateRouteAssignments(context, {
    branchId: input.branchId,
    vehicleId: input.defaultVehicleId,
    driverId: input.defaultDriverId,
    supervisorId: input.defaultSupervisorId,
  });
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const route = await tx.transportationRoute.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          academicYearId: input.academicYearId,
          code: input.code,
          nameEn: input.nameEn,
          nameAr: input.nameAr,
          direction: input.direction,
          operatingDays: input.operatingDays,
          status: input.status ?? 'ACTIVE',
          defaultVehicleId: input.defaultVehicleId ?? null,
          defaultDriverId: input.defaultDriverId ?? null,
          defaultSupervisorId: input.defaultSupervisorId ?? null,
          notes: input.notes ?? null,
          createdBy: context.user.id,
        },
      });
      await recordTransportationAudit(tx, {
        context,
        branchId: route.branchId,
        action: TRANSPORTATION_AUDIT_ACTIONS.routeCreated,
        entityType: 'transportation_route',
        entityId: route.id,
        details: { code: route.code, direction: route.direction },
      });
      return route;
    }),
  );
}

export async function updateRoute(context: AuthContext, input: RouteUpdateInput) {
  assertManage(context);
  const existing = await getRoute(context, input.id);
  if (input.branchId && input.branchId !== existing.branchId) {
    await requireBranch(context, input.branchId);
  }
  await validateRouteAssignments(context, {
    branchId: input.branchId ?? existing.branchId,
    vehicleId: input.defaultVehicleId,
    driverId: input.defaultDriverId,
    supervisorId: input.defaultSupervisorId,
  });
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const route = await tx.transportationRoute.update({
        where: { id: existing.id },
        data: {
          branchId: input.branchId,
          academicYearId: input.academicYearId,
          code: input.code,
          nameEn: input.nameEn,
          nameAr: input.nameAr,
          direction: input.direction,
          operatingDays: input.operatingDays,
          status: input.status,
          defaultVehicleId: input.defaultVehicleId,
          defaultDriverId: input.defaultDriverId,
          defaultSupervisorId: input.defaultSupervisorId,
          notes: input.notes,
          updatedBy: context.user.id,
        },
      });
      await recordTransportationAudit(tx, {
        context,
        branchId: route.branchId,
        action: TRANSPORTATION_AUDIT_ACTIONS.routeUpdated,
        entityType: 'transportation_route',
        entityId: route.id,
        details: { status: route.status },
      });
      return route;
    }),
  );
}

export async function replaceRouteStops(context: AuthContext, input: StopsReplaceInput) {
  assertManage(context);
  const route = await getRoute(context, input.routeId);
  const sequences = new Set<number>();
  for (const stop of input.stops) {
    if (sequences.has(stop.sequence)) {
      throw transportationError(
        400,
        'duplicate_stop_sequence',
        'Stop sequence numbers must be unique',
      );
    }
    sequences.add(stop.sequence);
  }
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const existing = await tx.transportationStop.findMany({
        where: { organizationId: context.user.organizationId, routeId: route.id },
      });
      // Preserve old stop rows for subscriptions and trip snapshots, then create the new
      // ordered set. Temporary high sequence values avoid the route/sequence uniqueness clash.
      for (const [index, stop] of existing.entries()) {
        await tx.transportationStop.update({
          where: { id: stop.id },
          data: { sequence: 1000 + index, isActive: false, updatedBy: context.user.id },
        });
      }
      if (input.stops.length > 0) {
        await tx.transportationStop.createMany({
          data: input.stops.map((stop) => ({
            organizationId: context.user.organizationId,
            branchId: route.branchId,
            routeId: route.id,
            sequence: stop.sequence,
            nameEn: stop.nameEn,
            nameAr: stop.nameAr,
            addressEn: stop.addressEn ?? null,
            addressAr: stop.addressAr ?? null,
            expectedTime: stop.expectedTime,
            latitude: stop.latitude ?? null,
            longitude: stop.longitude ?? null,
            isActive: stop.isActive ?? true,
            notes: stop.notes ?? null,
            createdBy: context.user.id,
          })),
        });
      }
      await recordTransportationAudit(tx, {
        context,
        branchId: route.branchId,
        action: TRANSPORTATION_AUDIT_ACTIONS.routeStopsUpdated,
        entityType: 'transportation_route',
        entityId: route.id,
        details: { stopCount: input.stops.length },
      });
      return tx.transportationStop.findMany({
        where: { organizationId: context.user.organizationId, routeId: route.id, isActive: true },
        orderBy: { sequence: 'asc' },
      });
    }),
  );
}
