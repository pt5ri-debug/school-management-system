import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import { accessibleBranchIds } from './shared';

export async function getTransportationPageOptions(context: AuthContext) {
  const branchIds = await accessibleBranchIds(context);
  const [
    branches,
    years,
    settings,
    vehicles,
    routes,
    staff,
    students,
    subscriptions,
    trips,
    incidents,
    maintenance,
    charges,
    feeRules,
    currencies,
    users,
  ] = await Promise.all([
    withSqliteRetry(() =>
      prisma.branch.findMany({
        where: {
          organizationId: context.user.organizationId,
          id: { in: branchIds },
          isActive: true,
        },
        orderBy: { code: 'asc' },
      }),
    ),
    withSqliteRetry(() =>
      prisma.academicYear.findMany({
        where: { organizationId: context.user.organizationId },
        orderBy: { startsOn: 'desc' },
      }),
    ),
    withSqliteRetry(() =>
      prisma.transportationSetting.findMany({
        where: { organizationId: context.user.organizationId, branchId: { in: branchIds } },
        include: { branch: true, academicYear: true },
      }),
    ),
    withSqliteRetry(() =>
      prisma.transportationVehicle.findMany({
        where: { organizationId: context.user.organizationId, branchId: { in: branchIds } },
        include: { branch: true },
        orderBy: { vehicleNumber: 'asc' },
      }),
    ),
    withSqliteRetry(() =>
      prisma.transportationRoute.findMany({
        where: { organizationId: context.user.organizationId, branchId: { in: branchIds } },
        include: {
          branch: true,
          academicYear: true,
          defaultVehicle: true,
          stops: { where: { isActive: true }, orderBy: { sequence: 'asc' } },
        },
        orderBy: { code: 'asc' },
      }),
    ),
    withSqliteRetry(() =>
      prisma.transportationStaff.findMany({
        where: { organizationId: context.user.organizationId, branchId: { in: branchIds } },
        include: {
          user: { select: { nameEn: true, nameAr: true } },
          branch: true,
          vehicleAssignments: { where: { assignedTo: null }, include: { vehicle: true } },
        },
        orderBy: { createdAt: 'asc' },
      }),
    ),
    withSqliteRetry(() =>
      prisma.student.findMany({
        where: {
          organizationId: context.user.organizationId,
          branchId: { in: branchIds },
          status: 'ACTIVE',
        },
        include: { personProfile: true, branch: true },
        orderBy: { studentNumber: 'asc' },
        take: 1000,
      }),
    ),
    withSqliteRetry(() =>
      prisma.transportationSubscription.findMany({
        where: { organizationId: context.user.organizationId, branchId: { in: branchIds } },
        include: {
          student: { include: { personProfile: true } },
          route: true,
          pickupStop: true,
          dropoffStop: true,
          branch: true,
        },
        orderBy: { startDate: 'desc' },
        take: 500,
      }),
    ),
    withSqliteRetry(() =>
      prisma.transportationTrip.findMany({
        where: { organizationId: context.user.organizationId, branchId: { in: branchIds } },
        include: {
          route: true,
          vehicle: true,
          branch: true,
          driver: { include: { user: { select: { nameEn: true, nameAr: true } } } },
          supervisor: { include: { user: { select: { nameEn: true, nameAr: true } } } },
          _count: { select: { students: true } },
        },
        orderBy: [{ serviceDate: 'desc' }, { scheduledStart: 'asc' }],
        take: 200,
      }),
    ),
    withSqliteRetry(() =>
      prisma.transportationIncident.findMany({
        where: { organizationId: context.user.organizationId, branchId: { in: branchIds } },
        include: {
          trip: { include: { route: true } },
          student: { include: { personProfile: true } },
          branch: true,
        },
        orderBy: { occurredAt: 'desc' },
        take: 200,
      }),
    ),
    withSqliteRetry(() =>
      prisma.transportationVehicleMaintenance.findMany({
        where: { organizationId: context.user.organizationId, branchId: { in: branchIds } },
        include: { vehicle: true, branch: true },
        orderBy: { maintenanceDate: 'desc' },
        take: 200,
      }),
    ),
    withSqliteRetry(() =>
      prisma.transportationCharge.findMany({
        where: { organizationId: context.user.organizationId, branchId: { in: branchIds } },
        include: {
          subscription: { include: { student: { include: { personProfile: true } }, route: true } },
          invoice: true,
          branch: true,
        },
        orderBy: { createdAt: 'desc' },
        take: 200,
      }),
    ),
    withSqliteRetry(() =>
      prisma.transportationFeeRule.findMany({
        where: { organizationId: context.user.organizationId, branchId: { in: branchIds } },
        include: { route: true, branch: true, academicYear: true },
        orderBy: { createdAt: 'desc' },
        take: 200,
      }),
    ),
    withSqliteRetry(() =>
      prisma.organizationCurrency.findMany({
        where: { organizationId: context.user.organizationId, isEnabled: true },
        include: { currency: true },
        orderBy: { currencyCode: 'asc' },
      }),
    ),
    withSqliteRetry(() =>
      prisma.user.findMany({
        where: { organizationId: context.user.organizationId, isActive: true },
        select: {
          id: true,
          nameEn: true,
          nameAr: true,
          email: true,
          employeeNumber: true,
          defaultBranchId: true,
          allBranches: true,
          branchAccess: { select: { branchId: true } },
        },
        orderBy: { nameEn: 'asc' },
        take: 1000,
      }),
    ),
  ]);
  return {
    branches,
    years,
    settings,
    vehicles,
    routes,
    staff,
    students,
    subscriptions,
    trips,
    incidents,
    maintenance,
    charges,
    feeRules,
    currencies,
    users,
  };
}

export type TransportationPageOptions = Awaited<ReturnType<typeof getTransportationPageOptions>>;

export function branchName(
  branch: { nameEn: string; nameAr: string },
  locale: 'en' | 'ar',
): string {
  return locale === 'ar' ? branch.nameAr : branch.nameEn;
}

export function studentLabel(
  student: { studentNumber: string; personProfile: { nameEn: string; nameAr: string | null } },
  locale: 'en' | 'ar',
): string {
  const name =
    locale === 'ar'
      ? (student.personProfile.nameAr ?? student.personProfile.nameEn)
      : student.personProfile.nameEn;
  return `${student.studentNumber} — ${name}`;
}

export function staffLabel(
  staff: { staffType: string; user: { nameEn: string; nameAr: string | null } },
  locale: 'en' | 'ar',
): string {
  const name = locale === 'ar' ? (staff.user.nameAr ?? staff.user.nameEn) : staff.user.nameEn;
  return `${staff.staffType} — ${name}`;
}
