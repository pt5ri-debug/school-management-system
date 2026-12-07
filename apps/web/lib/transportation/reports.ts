import 'server-only';
import type { z } from 'zod';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import type { reportQuerySchema } from './schemas';
import {
  accessibleBranchIds,
  activeSubscriptionCount,
  dateOnly,
  dateRangeFilter,
  requireBranch,
  servicePeriodsFor,
  transportationError,
} from './shared';

type ReportQuery = z.infer<typeof reportQuerySchema>;

export interface ReportResult {
  report: string;
  title: string;
  columns: string[];
  rows: Array<Array<string | number | null>>;
  generatedAt: string;
}

function baseWhere(context: AuthContext, query: ReportQuery, branchIds: string[]) {
  return {
    organizationId: context.user.organizationId,
    branchId: { in: branchIds },
    ...(query.routeId ? { routeId: query.routeId } : {}),
    ...(query.vehicleId ? { vehicleId: query.vehicleId } : {}),
    ...(query.studentId ? { studentId: query.studentId } : {}),
    ...(query.status ? { status: query.status } : {}),
  };
}

export async function getTransportationReport(
  context: AuthContext,
  query: ReportQuery,
): Promise<ReportResult> {
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  const where = baseWhere(context, query, branchIds);
  const dateFilter = dateRangeFilter(query.from, query.to);
  const generatedAt = new Date().toISOString();

  if (query.report === 'VEHICLES') {
    const rows = await withSqliteRetry(() =>
      prisma.transportationVehicle.findMany({
        where: { organizationId: where.organizationId, branchId: where.branchId },
        include: { branch: true },
        orderBy: [{ branchId: 'asc' }, { vehicleNumber: 'asc' }],
      }),
    );
    return {
      report: query.report,
      title: 'Vehicle registry',
      columns: [
        'Branch',
        'Vehicle',
        'Plate',
        'Type',
        'Capacity',
        'Status',
        'Registration expiry',
        'Insurance expiry',
        'Inspection expiry',
      ],
      rows: rows.map((row) => [
        row.branch.nameEn,
        row.vehicleNumber,
        row.registrationPlate,
        row.vehicleType,
        row.passengerCapacity,
        row.status,
        row.registrationExpiry?.toISOString().slice(0, 10) ?? null,
        row.insuranceExpiry?.toISOString().slice(0, 10) ?? null,
        row.inspectionExpiry?.toISOString().slice(0, 10) ?? null,
      ]),
      generatedAt,
    };
  }

  if (query.report === 'VEHICLE_AVAILABILITY') {
    const rows = await withSqliteRetry(() =>
      prisma.transportationVehicle.findMany({
        where: { organizationId: where.organizationId, branchId: where.branchId },
        include: {
          branch: true,
          trips: { where: { serviceDate: dateFilter } },
          maintenance: { where: { status: { in: ['SCHEDULED', 'IN_PROGRESS'] } } },
        },
        orderBy: { vehicleNumber: 'asc' },
      }),
    );
    return {
      report: query.report,
      title: 'Vehicle availability',
      columns: ['Branch', 'Vehicle', 'Status', 'Trips in range', 'Open maintenance'],
      rows: rows.map((row) => [
        row.branch.nameEn,
        row.vehicleNumber,
        row.status,
        row.trips.length,
        row.maintenance.length,
      ]),
      generatedAt,
    };
  }

  if (query.report === 'STAFF_ASSIGNMENTS') {
    const rows = await withSqliteRetry(() =>
      prisma.transportationStaff.findMany({
        where: {
          organizationId: where.organizationId,
          branchId: where.branchId,
          ...(query.driverId ? { id: query.driverId } : {}),
          ...(query.supervisorId ? { id: query.supervisorId } : {}),
        },
        include: {
          branch: true,
          user: { select: { nameEn: true, nameAr: true } },
          vehicleAssignments: { include: { vehicle: true }, orderBy: { assignedFrom: 'desc' } },
        },
        orderBy: { createdAt: 'asc' },
      }),
    );
    return {
      report: query.report,
      title: 'Driver and supervisor assignments',
      columns: [
        'Branch',
        'Name',
        'Type',
        'Status',
        'License expiry',
        'Current vehicle assignments',
      ],
      rows: rows.map((row) => [
        row.branch.nameEn,
        row.user.nameEn,
        row.staffType,
        row.status,
        row.licenseExpiry?.toISOString().slice(0, 10) ?? null,
        row.vehicleAssignments
          .filter((assignment) => !assignment.assignedTo)
          .map((assignment) => assignment.vehicle.vehicleNumber)
          .join(', ') || null,
      ]),
      generatedAt,
    };
  }

  if (query.report === 'ROUTES') {
    const rows = await withSqliteRetry(() =>
      prisma.transportationRoute.findMany({
        where: {
          organizationId: where.organizationId,
          branchId: where.branchId,
          ...(query.academicYearId ? { academicYearId: query.academicYearId } : {}),
        },
        include: {
          branch: true,
          defaultVehicle: true,
          stops: { where: { isActive: true }, orderBy: { sequence: 'asc' } },
        },
        orderBy: { code: 'asc' },
      }),
    );
    return {
      report: query.report,
      title: 'Routes and stops',
      columns: ['Branch', 'Code', 'Name', 'Direction', 'Days', 'Status', 'Vehicle', 'Stops'],
      rows: rows.map((row) => [
        row.branch.nameEn,
        row.code,
        row.nameEn,
        row.direction,
        row.operatingDays,
        row.status,
        row.defaultVehicle?.vehicleNumber ?? null,
        row.stops
          .map((stop) => `${stop.sequence}. ${stop.nameEn} ${stop.expectedTime}`)
          .join(' | '),
      ]),
      generatedAt,
    };
  }

  if (query.report === 'SUBSCRIPTIONS') {
    const rows = await withSqliteRetry(() =>
      prisma.transportationSubscription.findMany({
        where: {
          ...where,
          ...(query.academicYearId ? { academicYearId: query.academicYearId } : {}),
          ...(query.routeId ? { routeId: query.routeId } : {}),
          ...(query.from || query.to ? { startDate: dateFilter } : {}),
        },
        include: {
          branch: true,
          student: { include: { personProfile: true } },
          route: true,
          pickupStop: true,
          dropoffStop: true,
        },
        orderBy: { startDate: 'desc' },
      }),
    );
    return {
      report: query.report,
      title: 'Student transportation subscriptions',
      columns: [
        'Branch',
        'Student',
        'Student number',
        'Route',
        'Period',
        'Pickup',
        'Drop-off',
        'Start',
        'End',
        'Status',
      ],
      rows: rows.map((row) => [
        row.branch.nameEn,
        row.student.personProfile.nameEn,
        row.student.studentNumber,
        row.route.code,
        row.servicePeriod,
        row.pickupStop.nameEn,
        row.dropoffStop.nameEn,
        row.startDate.toISOString().slice(0, 10),
        row.endDate.toISOString().slice(0, 10),
        row.status,
      ]),
      generatedAt,
    };
  }

  if (query.report === 'PASSENGER_ALLOCATION') {
    const serviceDate = dateOnly(query.from ?? new Date());
    const routes = await withSqliteRetry(() =>
      prisma.transportationRoute.findMany({
        where: { organizationId: where.organizationId, branchId: where.branchId, status: 'ACTIVE' },
        include: { branch: true, defaultVehicle: true },
        orderBy: { code: 'asc' },
      }),
    );
    const rows: Array<Array<string | number | null>> = [];
    for (const route of routes) {
      for (const period of servicePeriodsFor(
        route.direction === 'BOTH' ? 'BOTH' : route.direction,
      )) {
        const allocated = await activeSubscriptionCount(prisma, {
          organizationId: context.user.organizationId,
          routeId: route.id,
          serviceDate,
          servicePeriod: period,
        });
        rows.push([
          route.branch.nameEn,
          route.code,
          route.nameEn,
          period,
          serviceDate.toISOString().slice(0, 10),
          allocated,
          route.defaultVehicle?.passengerCapacity ?? null,
          route.defaultVehicle
            ? Math.max(0, route.defaultVehicle.passengerCapacity - allocated)
            : null,
        ]);
      }
    }
    return {
      report: query.report,
      title: 'Passenger allocation by vehicle',
      columns: ['Branch', 'Route', 'Name', 'Period', 'Date', 'Allocated', 'Capacity', 'Available'],
      rows,
      generatedAt,
    };
  }

  if (query.report === 'DAILY_TRIPS' || query.report === 'TRIP_OUTCOMES') {
    const rows = await withSqliteRetry(() =>
      prisma.transportationTrip.findMany({
        where: {
          organizationId: where.organizationId,
          branchId: where.branchId,
          ...(query.routeId ? { routeId: query.routeId } : {}),
          ...(query.vehicleId ? { vehicleId: query.vehicleId } : {}),
          ...(query.driverId ? { driverId: query.driverId } : {}),
          ...(query.supervisorId ? { supervisorId: query.supervisorId } : {}),
          ...(query.status ? { status: query.status } : {}),
          ...(dateFilter ? { serviceDate: dateFilter } : {}),
        },
        include: {
          branch: true,
          route: true,
          vehicle: true,
          _count: { select: { students: true, incidents: true } },
        },
        orderBy: [{ serviceDate: 'desc' }, { scheduledStart: 'asc' }],
      }),
    );
    return {
      report: query.report,
      title:
        query.report === 'DAILY_TRIPS' ? 'Daily trip schedule' : 'Completed and cancelled trips',
      columns: [
        'Date',
        'Branch',
        'Route',
        'Period',
        'Vehicle',
        'Status',
        'Scheduled start',
        'Scheduled end',
        'Students',
        'Incidents',
      ],
      rows: rows.map((row) => [
        row.serviceDate.toISOString().slice(0, 10),
        row.branch.nameEn,
        row.route.code,
        row.servicePeriod,
        row.vehicle.vehicleNumber,
        row.status,
        row.scheduledStart.toISOString(),
        row.scheduledEnd.toISOString(),
        row._count.students,
        row._count.incidents,
      ]),
      generatedAt,
    };
  }

  if (query.report === 'MOVEMENTS' || query.report === 'RECONCILIATION') {
    const rows = await withSqliteRetry(() =>
      prisma.transportationTripStudent.findMany({
        where: {
          organizationId: where.organizationId,
          branchId: where.branchId,
          ...(query.tripId ? { tripId: query.tripId } : {}),
          ...(query.studentId ? { studentId: query.studentId } : {}),
          ...(query.status ? { status: query.status } : {}),
          ...(query.report === 'RECONCILIATION' ? { status: { in: ['EXPECTED', 'BOARDED'] } } : {}),
        },
        include: {
          trip: { include: { route: true, vehicle: true } },
          student: { include: { personProfile: true } },
          movementEvents: { orderBy: { eventAt: 'asc' } },
        },
        orderBy: { createdAt: 'desc' },
        take: 500,
      }),
    );
    return {
      report: query.report,
      title:
        query.report === 'MOVEMENTS'
          ? 'Student boarding and drop-off records'
          : 'Unresolved trip reconciliation',
      columns: [
        'Date',
        'Trip',
        'Route',
        'Student',
        'Status',
        'Boarded',
        'Dropped off',
        'Last event',
        'Notes',
      ],
      rows: rows.map((row) => [
        row.trip.serviceDate.toISOString().slice(0, 10),
        row.trip.id,
        row.trip.route.code,
        row.student.personProfile.nameEn,
        row.status,
        row.boardedAt?.toISOString() ?? null,
        row.droppedOffAt?.toISOString() ?? null,
        row.movementEvents.at(-1)?.eventType ?? null,
        row.notes,
      ]),
      generatedAt,
    };
  }

  if (query.report === 'INCIDENTS') {
    const rows = await withSqliteRetry(() =>
      prisma.transportationIncident.findMany({
        where: {
          organizationId: where.organizationId,
          branchId: where.branchId,
          ...(query.status ? { status: query.status } : {}),
          ...(query.studentId ? { studentId: query.studentId } : {}),
          ...(dateFilter ? { occurredAt: dateFilter } : {}),
        },
        include: {
          branch: true,
          trip: { include: { route: true } },
          student: { include: { personProfile: true } },
        },
        orderBy: { occurredAt: 'desc' },
      }),
    );
    return {
      report: query.report,
      title: 'Transportation incidents',
      columns: [
        'Reference',
        'Date',
        'Branch',
        'Type',
        'Severity',
        'Status',
        'Student',
        'Route',
        'Description',
      ],
      rows: rows.map((row) => [
        row.reference,
        row.occurredAt.toISOString(),
        row.branch.nameEn,
        row.type,
        row.severity,
        row.status,
        row.student?.personProfile.nameEn ?? null,
        row.trip?.route.code ?? null,
        row.description,
      ]),
      generatedAt,
    };
  }

  if (query.report === 'MAINTENANCE') {
    const rows = await withSqliteRetry(() =>
      prisma.transportationVehicleMaintenance.findMany({
        where: {
          organizationId: where.organizationId,
          branchId: where.branchId,
          ...(query.vehicleId ? { vehicleId: query.vehicleId } : {}),
          ...(dateFilter ? { maintenanceDate: dateFilter } : {}),
        },
        include: { branch: true, vehicle: true },
        orderBy: { maintenanceDate: 'desc' },
      }),
    );
    return {
      report: query.report,
      title: 'Vehicle maintenance',
      columns: [
        'Date',
        'Branch',
        'Vehicle',
        'Type',
        'Status',
        'Mileage',
        'Cost minor',
        'Currency',
        'Provider',
        'Next maintenance',
      ],
      rows: rows.map((row) => [
        row.maintenanceDate.toISOString().slice(0, 10),
        row.branch.nameEn,
        row.vehicle.vehicleNumber,
        row.maintenanceType,
        row.status,
        row.mileage,
        row.costMinor,
        row.currencyCode,
        row.serviceProvider,
        row.nextMaintenanceDate?.toISOString().slice(0, 10) ?? null,
      ]),
      generatedAt,
    };
  }

  if (query.report === 'FEES') {
    const rows = await withSqliteRetry(() =>
      prisma.transportationCharge.findMany({
        where: {
          organizationId: where.organizationId,
          branchId: where.branchId,
          ...(query.status ? { status: query.status } : {}),
        },
        include: {
          branch: true,
          subscription: { include: { student: { include: { personProfile: true } }, route: true } },
          invoice: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
    );
    return {
      report: query.report,
      title: 'Transportation fees',
      columns: [
        'Branch',
        'Student',
        'Route',
        'Period key',
        'Cycle',
        'Amount minor',
        'Currency',
        'Status',
        'Invoice',
      ],
      rows: rows.map((row) => [
        row.branch.nameEn,
        row.subscription.student.personProfile.nameEn,
        row.subscription.route.code,
        row.periodKey,
        row.billingCycle,
        row.amountMinor,
        row.currencyCode,
        row.status,
        row.invoice?.invoiceNumber ?? null,
      ]),
      generatedAt,
    };
  }

  throw transportationError(400, 'unsupported_report', 'The requested report is not supported');
}

export function toCsv(result: ReportResult): string {
  const escape = (value: string | number | null) => {
    const text = value === null ? '' : String(value);
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  return [result.columns, ...result.rows].map((row) => row.map(escape).join(',')).join('\n');
}
