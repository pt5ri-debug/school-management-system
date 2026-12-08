import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import { MAINTENANCE_PERMISSIONS } from './constants';
import { ensureFacilityCatalogs } from './defaults';
import {
  assertPermission,
  accessibleBranchIds,
  getMaintenanceSetting,
  maintenanceError,
  recordMaintenanceEvent,
  requireBranch,
} from './shared';

export async function getFacilityOptions(context: AuthContext) {
  await ensureFacilityCatalogs(context);
  const organizationId = context.user.organizationId;
  const branchIds = await accessibleBranchIds(context);
  const [
    branches,
    warehouses,
    classrooms,
    types,
    categories,
    priorities,
    teams,
    employees,
    facilities,
    assets,
    items,
    suppliers,
    departments,
    workOrders,
  ] = await Promise.all([
    withSqliteRetry(() =>
      prisma.branch.findMany({
        where: { organizationId, id: { in: branchIds }, isActive: true },
        select: { id: true, code: true, nameEn: true, nameAr: true },
        orderBy: { nameEn: 'asc' },
      }),
    ),
    withSqliteRetry(() =>
      prisma.warehouse.findMany({
        where: { organizationId, branchId: { in: branchIds } },
        select: { id: true, branchId: true, code: true, nameEn: true, nameAr: true },
        orderBy: { nameEn: 'asc' },
      }),
    ),
    withSqliteRetry(() =>
      prisma.classroom.findMany({
        where: { organizationId, branchId: { in: branchIds }, isActive: true },
        select: { id: true, branchId: true, code: true, nameEn: true, nameAr: true },
        orderBy: { nameEn: 'asc' },
        take: 1000,
      }),
    ),
    withSqliteRetry(() =>
      prisma.facilityType.findMany({
        where: { organizationId, isActive: true },
        orderBy: { nameEn: 'asc' },
      }),
    ),
    withSqliteRetry(() =>
      prisma.maintenanceCategory.findMany({
        where: { organizationId, isActive: true },
        orderBy: { nameEn: 'asc' },
      }),
    ),
    withSqliteRetry(() =>
      prisma.maintenancePriority.findMany({
        where: { organizationId, isActive: true },
        orderBy: { level: 'asc' },
      }),
    ),
    withSqliteRetry(() =>
      prisma.maintenanceTeam.findMany({
        where: { organizationId, branchId: { in: branchIds }, isActive: true },
        orderBy: { nameEn: 'asc' },
      }),
    ),
    withSqliteRetry(() =>
      prisma.hrEmployee.findMany({
        where: { organizationId, branchId: { in: branchIds }, isActive: true },
        select: { id: true, branchId: true, employeeNumber: true, nameEn: true, nameAr: true },
        orderBy: { nameEn: 'asc' },
        take: 500,
      }),
    ),
    withSqliteRetry(() =>
      prisma.facility.findMany({
        where: { organizationId, branchId: { in: branchIds }, isActive: true },
        select: { id: true, branchId: true, code: true, nameEn: true, nameAr: true },
        orderBy: { code: 'asc' },
        take: 1000,
      }),
    ),
    withSqliteRetry(() =>
      prisma.fixedAsset.findMany({
        where: { organizationId, branchId: { in: branchIds } },
        select: { id: true, branchId: true, assetNumber: true, nameEn: true, nameAr: true },
        orderBy: { assetNumber: 'asc' },
        take: 1000,
      }),
    ),
    withSqliteRetry(() =>
      prisma.inventoryItem.findMany({
        where: { organizationId, isActive: true },
        select: { id: true, code: true, nameEn: true, nameAr: true, defaultUnitCostMinor: true },
        orderBy: { nameEn: 'asc' },
        take: 1000,
      }),
    ),
    withSqliteRetry(() =>
      prisma.supplier.findMany({
        where: { organizationId, branchId: { in: branchIds }, isActive: true },
        select: { id: true, branchId: true, code: true, nameEn: true, nameAr: true },
        orderBy: { nameEn: 'asc' },
        take: 500,
      }),
    ),
    withSqliteRetry(() =>
      prisma.workOrder.findMany({
        where: {
          organizationId,
          branchId: { in: branchIds },
          status: { notIn: ['CLOSED', 'CANCELLED'] },
        },
        select: { id: true, branchId: true, workOrderNumber: true, title: true, status: true },
        orderBy: { createdAt: 'desc' },
        take: 500,
      }),
    ),
    withSqliteRetry(() =>
      prisma.hrDepartment.findMany({
        where: { organizationId, branchId: { in: branchIds }, isActive: true },
        select: { id: true, branchId: true, code: true, nameEn: true, nameAr: true },
        orderBy: { nameEn: 'asc' },
      }),
    ),
  ]);
  return {
    branches,
    warehouses,
    classrooms,
    types,
    categories,
    priorities,
    teams,
    employees,
    facilities,
    assets,
    items,
    suppliers,
    departments,
    workOrders,
  };
}

export async function getFacilitySettings(context: AuthContext, branchId: string) {
  assertPermission(context, MAINTENANCE_PERMISSIONS.settingsManage);
  return getMaintenanceSetting(context, branchId);
}

export async function updateFacilitySettings(
  context: AuthContext,
  input: {
    branchId: string;
    currencyCode: string;
    requestPrefix?: string;
    workOrderPrefix?: string;
    planPrefix?: string;
    inspectionPrefix?: string;
    contractPrefix?: string;
    defaultResponseHours?: number;
    defaultCompletionDays?: number;
    requireSeparateApprover?: boolean;
    allowSelfApproval?: boolean;
    safetyVerificationRequired?: boolean;
    autoGeneratePreventive?: boolean;
    preventiveHorizonDays?: number;
    notes?: string | null;
  },
) {
  assertPermission(context, MAINTENANCE_PERMISSIONS.settingsManage);
  await requireBranch(context, input.branchId);
  const enabled = await withSqliteRetry(() =>
    prisma.organizationCurrency.findFirst({
      where: {
        organizationId: context.user.organizationId,
        currencyCode: input.currencyCode,
        isEnabled: true,
      },
      select: { currencyCode: true },
    }),
  );
  if (!enabled) throw maintenanceError(400, 'currency_not_enabled', 'Currency is not enabled');
  const existing = await getMaintenanceSetting(context, input.branchId);
  const updated = await withSqliteRetry(() =>
    prisma.maintenanceSetting.update({
      where: { id: existing.id },
      data: {
        currencyCode: input.currencyCode,
        requestPrefix: input.requestPrefix,
        workOrderPrefix: input.workOrderPrefix,
        planPrefix: input.planPrefix,
        inspectionPrefix: input.inspectionPrefix,
        contractPrefix: input.contractPrefix,
        defaultResponseHours: input.defaultResponseHours,
        defaultCompletionDays: input.defaultCompletionDays,
        requireSeparateApprover: input.requireSeparateApprover,
        allowSelfApproval: input.allowSelfApproval,
        safetyVerificationRequired: input.safetyVerificationRequired,
        autoGeneratePreventive: input.autoGeneratePreventive,
        preventiveHorizonDays: input.preventiveHorizonDays,
        notes: input.notes,
        updatedBy: context.user.id,
      },
    }),
  );
  await recordMaintenanceEvent(prisma, {
    context,
    branchId: input.branchId,
    entityType: 'maintenance_setting',
    entityId: updated.id,
    action: 'maintenance.settings.updated',
    details: { currencyCode: input.currencyCode },
  });
  return updated;
}

export async function listFacilityTypes(context: AuthContext) {
  assertPermission(context, MAINTENANCE_PERMISSIONS.settingsManage);
  await ensureFacilityCatalogs(context);
  return withSqliteRetry(() =>
    prisma.facilityType.findMany({
      where: { organizationId: context.user.organizationId },
      orderBy: [{ category: 'asc' }, { nameEn: 'asc' }],
    }),
  );
}

export async function createFacilityType(
  context: AuthContext,
  input: { code: string; nameEn: string; nameAr: string; category: string; isActive?: boolean },
) {
  assertPermission(context, MAINTENANCE_PERMISSIONS.settingsManage);
  const type = await withSqliteRetry(() =>
    prisma.facilityType.create({
      data: {
        organizationId: context.user.organizationId,
        code: input.code.toUpperCase(),
        nameEn: input.nameEn,
        nameAr: input.nameAr,
        category: input.category,
        isActive: input.isActive ?? true,
        createdBy: context.user.id,
      },
    }),
  );
  await recordMaintenanceEvent(prisma, {
    context,
    branchId: null,
    entityType: 'facility_type',
    entityId: type.id,
    action: 'facilities.type.created',
  });
  return type;
}

export async function updateFacilityType(
  context: AuthContext,
  input: { id: string; nameEn?: string; nameAr?: string; category?: string; isActive?: boolean },
) {
  assertPermission(context, MAINTENANCE_PERMISSIONS.settingsManage);
  const existing = await withSqliteRetry(() =>
    prisma.facilityType.findFirst({
      where: { id: input.id, organizationId: context.user.organizationId },
    }),
  );
  if (!existing) throw maintenanceError(404, 'type_not_found', 'Facility type was not found');
  const type = await withSqliteRetry(() =>
    prisma.facilityType.update({
      where: { id: existing.id },
      data: {
        nameEn: input.nameEn,
        nameAr: input.nameAr,
        category: input.category,
        isActive: input.isActive,
        updatedBy: context.user.id,
      },
    }),
  );
  await recordMaintenanceEvent(prisma, {
    context,
    branchId: null,
    entityType: 'facility_type',
    entityId: type.id,
    action: 'facilities.type.updated',
  });
  return type;
}

export async function createMaintenanceCategory(
  context: AuthContext,
  input: {
    code: string;
    nameEn: string;
    nameAr: string;
    isSafetyCritical?: boolean;
    isActive?: boolean;
  },
) {
  assertPermission(context, MAINTENANCE_PERMISSIONS.settingsManage);
  return withSqliteRetry(() =>
    prisma.maintenanceCategory.create({
      data: {
        organizationId: context.user.organizationId,
        code: input.code.toUpperCase(),
        nameEn: input.nameEn,
        nameAr: input.nameAr,
        isSafetyCritical: input.isSafetyCritical ?? false,
        isActive: input.isActive ?? true,
        createdBy: context.user.id,
      },
    }),
  );
}

export async function createMaintenancePriority(
  context: AuthContext,
  input: {
    code: string;
    nameEn: string;
    nameAr: string;
    level: number;
    color?: string | null;
    responseHours?: number | null;
    isActive?: boolean;
  },
) {
  assertPermission(context, MAINTENANCE_PERMISSIONS.settingsManage);
  return withSqliteRetry(() =>
    prisma.maintenancePriority.create({
      data: {
        organizationId: context.user.organizationId,
        code: input.code.toUpperCase(),
        nameEn: input.nameEn,
        nameAr: input.nameAr,
        level: input.level,
        color: input.color ?? null,
        responseHours: input.responseHours ?? null,
        isActive: input.isActive ?? true,
        createdBy: context.user.id,
      },
    }),
  );
}

export async function listMaintenanceTeams(context: AuthContext, branchId?: string) {
  assertPermission(context, MAINTENANCE_PERMISSIONS.workOrderView);
  const branchIds = branchId ? [branchId] : await accessibleBranchIds(context);
  if (branchId) await requireBranch(context, branchId);
  return withSqliteRetry(() =>
    prisma.maintenanceTeam.findMany({
      where: { organizationId: context.user.organizationId, branchId: { in: branchIds } },
      include: {
        supervisor: { select: { id: true, nameEn: true, nameAr: true } },
        members: {
          include: {
            employee: { select: { id: true, nameEn: true, nameAr: true, employeeNumber: true } },
          },
        },
      },
      orderBy: { nameEn: 'asc' },
    }),
  );
}

export async function createMaintenanceTeam(
  context: AuthContext,
  input: {
    branchId: string;
    code: string;
    nameEn: string;
    nameAr: string;
    supervisorEmployeeId?: string | null;
  },
) {
  assertPermission(context, MAINTENANCE_PERMISSIONS.teamManage);
  await requireBranch(context, input.branchId);
  const team = await withSqliteRetry(() =>
    prisma.maintenanceTeam.create({
      data: {
        organizationId: context.user.organizationId,
        branchId: input.branchId,
        code: input.code.toUpperCase(),
        nameEn: input.nameEn,
        nameAr: input.nameAr,
        supervisorEmployeeId: input.supervisorEmployeeId ?? null,
        createdBy: context.user.id,
      },
    }),
  );
  await recordMaintenanceEvent(prisma, {
    context,
    branchId: input.branchId,
    entityType: 'maintenance_team',
    entityId: team.id,
    action: 'maintenance.team.created',
  });
  return team;
}

export async function addMaintenanceTeamMember(
  context: AuthContext,
  input: { teamId: string; employeeId: string; memberRole?: string },
) {
  assertPermission(context, MAINTENANCE_PERMISSIONS.teamManage);
  const team = await withSqliteRetry(() =>
    prisma.maintenanceTeam.findFirst({
      where: { id: input.teamId, organizationId: context.user.organizationId },
    }),
  );
  if (!team) throw maintenanceError(404, 'team_not_found', 'Maintenance team was not found');
  await requireBranch(context, team.branchId);
  const employee = await withSqliteRetry(() =>
    prisma.hrEmployee.findFirst({
      where: {
        id: input.employeeId,
        organizationId: context.user.organizationId,
        branchId: team.branchId,
        isActive: true,
      },
    }),
  );
  if (!employee) throw maintenanceError(404, 'employee_not_found', 'Employee was not found');
  return withSqliteRetry(() =>
    prisma.maintenanceTeamMember.create({
      data: {
        organizationId: context.user.organizationId,
        branchId: team.branchId,
        teamId: team.id,
        employeeId: employee.id,
        memberRole: input.memberRole ?? 'TECHNICIAN',
        createdBy: context.user.id,
      },
    }),
  );
}
