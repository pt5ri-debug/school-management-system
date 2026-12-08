import 'server-only';
import type { Prisma } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import { FACILITIES_PERMISSIONS, FACILITY_STATUSES } from './constants';
import {
  accessibleBranchIds,
  assertEmployee,
  assertPermission,
  dateRangeFilter,
  maintenanceError,
  pageParams,
  parseDate,
  recordMaintenanceEvent,
  requireBranch,
} from './shared';

const facilityInclude = {
  facilityType: true,
  parent: { select: { id: true, code: true, nameEn: true, nameAr: true } },
  classroom: { select: { id: true, code: true, nameEn: true, nameAr: true } },
  department: { select: { id: true, code: true, nameEn: true, nameAr: true } },
  responsibleEmployee: { select: { id: true, employeeNumber: true, nameEn: true, nameAr: true } },
} satisfies Prisma.FacilityInclude;

export async function listFacilities(
  context: AuthContext,
  query: {
    branchId?: string;
    typeId?: string;
    status?: string;
    search?: string;
    page?: number;
    pageSize?: number;
  } = {},
) {
  assertPermission(context, FACILITIES_PERMISSIONS.view);
  if (query.branchId) await requireBranch(context, query.branchId);
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  const { skip, take } = pageParams(query.page, query.pageSize);
  const where: Prisma.FacilityWhereInput = {
    organizationId: context.user.organizationId,
    branchId: { in: branchIds },
    ...(query.typeId ? { facilityTypeId: query.typeId } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.search
      ? {
          OR: [
            { code: { contains: query.search } },
            { nameEn: { contains: query.search } },
            { nameAr: { contains: query.search } },
            { building: { contains: query.search } },
          ],
        }
      : {}),
  };
  const [facilities, total] = await Promise.all([
    withSqliteRetry(() =>
      prisma.facility.findMany({
        where,
        include: facilityInclude,
        orderBy: [{ building: 'asc' }, { floor: 'asc' }, { code: 'asc' }],
        skip,
        take,
      }),
    ),
    withSqliteRetry(() => prisma.facility.count({ where })),
  ]);
  return { facilities, total };
}

export async function getFacility(context: AuthContext, facilityId: string) {
  assertPermission(context, FACILITIES_PERMISSIONS.view);
  const facility = await withSqliteRetry(() =>
    prisma.facility.findFirst({
      where: { id: facilityId, organizationId: context.user.organizationId },
      include: {
        ...facilityInclude,
        components: { orderBy: { code: 'asc' } },
        restrictions: { orderBy: { startsAt: 'desc' }, take: 50 },
        downtime: { orderBy: { startAt: 'desc' }, take: 50 },
        maintenanceRequests: { orderBy: { requestDate: 'desc' }, take: 10 },
        workOrders: { orderBy: { createdAt: 'desc' }, take: 10 },
        preventivePlans: { where: { isActive: true }, orderBy: { nextDueDate: 'asc' }, take: 10 },
        inspections: { orderBy: { inspectionDate: 'desc' }, take: 10 },
      },
    }),
  );
  if (!facility) throw maintenanceError(404, 'facility_not_found', 'Facility was not found');
  await requireBranch(context, facility.branchId);
  return facility;
}

async function assertParentHierarchy(
  context: AuthContext,
  branchId: string,
  facilityId: string | null,
  parentId: string | null | undefined,
): Promise<void> {
  if (!parentId) return;
  if (facilityId && parentId === facilityId) {
    throw maintenanceError(400, 'invalid_parent', 'A facility cannot be its own parent');
  }
  let cursor: string | null = parentId;
  const visited = new Set<string>();
  while (cursor) {
    if (facilityId && cursor === facilityId) {
      throw maintenanceError(
        400,
        'circular_hierarchy',
        'Facility hierarchy cannot contain a cycle',
      );
    }
    if (visited.has(cursor)) {
      throw maintenanceError(
        400,
        'circular_hierarchy',
        'Facility hierarchy cannot contain a cycle',
      );
    }
    visited.add(cursor);
    const parent = await withSqliteRetry(() =>
      prisma.facility.findFirst({
        where: {
          id: cursor ?? undefined,
          organizationId: context.user.organizationId,
          branchId,
        },
        select: { id: true, parentId: true },
      }),
    );
    if (!parent) throw maintenanceError(404, 'parent_not_found', 'Parent facility was not found');
    cursor = parent.parentId;
  }
}

export async function createFacility(
  context: AuthContext,
  input: {
    branchId: string;
    code: string;
    nameEn: string;
    nameAr: string;
    facilityTypeId: string;
    parentId?: string | null;
    classroomId?: string | null;
    building?: string | null;
    floor?: string | null;
    zone?: string | null;
    roomNumber?: string | null;
    location?: string | null;
    capacity?: number | null;
    status?: string;
    departmentId?: string | null;
    responsibleEmployeeId?: string | null;
    description?: string | null;
  },
) {
  assertPermission(context, FACILITIES_PERMISSIONS.manage);
  await requireBranch(context, input.branchId);
  const organizationId = context.user.organizationId;
  const type = await withSqliteRetry(() =>
    prisma.facilityType.findFirst({
      where: { id: input.facilityTypeId ?? undefined, organizationId, isActive: true },
    }),
  );
  if (!type) throw maintenanceError(404, 'type_not_found', 'Facility type was not found');
  await assertParentHierarchy(context, input.branchId, null, input.parentId);
  if (input.classroomId) {
    const classroom = await withSqliteRetry(() =>
      prisma.classroom.findFirst({
        where: {
          id: input.classroomId ?? undefined,
          organizationId,
          branchId: input.branchId,
          isActive: true,
        },
      }),
    );
    if (!classroom) throw maintenanceError(404, 'classroom_not_found', 'Classroom was not found');
  }
  if (input.departmentId) {
    const department = await withSqliteRetry(() =>
      prisma.hrDepartment.findFirst({
        where: {
          id: input.departmentId ?? undefined,
          organizationId,
          branchId: input.branchId,
          isActive: true,
        },
      }),
    );
    if (!department)
      throw maintenanceError(404, 'department_not_found', 'Department was not found');
  }
  await assertEmployee(context, input.branchId, input.responsibleEmployeeId);
  const status = input.status ?? 'AVAILABLE';
  if (!FACILITY_STATUSES.includes(status as (typeof FACILITY_STATUSES)[number])) {
    throw maintenanceError(400, 'invalid_status', 'Facility status is not valid');
  }
  const facility = await withSqliteRetry(() =>
    prisma.facility.create({
      data: {
        organizationId,
        branchId: input.branchId,
        code: input.code.toUpperCase(),
        nameEn: input.nameEn,
        nameAr: input.nameAr,
        facilityTypeId: type.id,
        parentId: input.parentId ?? null,
        classroomId: input.classroomId ?? null,
        building: input.building ?? null,
        floor: input.floor ?? null,
        zone: input.zone ?? null,
        roomNumber: input.roomNumber ?? null,
        location: input.location ?? null,
        capacity: input.capacity ?? null,
        status,
        departmentId: input.departmentId ?? null,
        responsibleEmployeeId: input.responsibleEmployeeId ?? null,
        description: input.description ?? null,
        createdBy: context.user.id,
        updatedBy: context.user.id,
      },
      include: facilityInclude,
    }),
  );
  await recordMaintenanceEvent(prisma, {
    context,
    branchId: facility.branchId,
    entityType: 'facility',
    entityId: facility.id,
    action: 'facilities.facility.created',
    details: { code: facility.code, facilityType: type.code },
  });
  return facility;
}

export async function updateFacility(
  context: AuthContext,
  facilityId: string,
  input: {
    nameEn?: string;
    nameAr?: string;
    facilityTypeId?: string;
    parentId?: string | null;
    classroomId?: string | null;
    building?: string | null;
    floor?: string | null;
    zone?: string | null;
    roomNumber?: string | null;
    location?: string | null;
    capacity?: number | null;
    status?: string;
    departmentId?: string | null;
    responsibleEmployeeId?: string | null;
    description?: string | null;
    isActive?: boolean;
  },
) {
  assertPermission(context, FACILITIES_PERMISSIONS.manage);
  const existing = await withSqliteRetry(() =>
    prisma.facility.findFirst({
      where: { id: facilityId, organizationId: context.user.organizationId },
    }),
  );
  if (!existing) throw maintenanceError(404, 'facility_not_found', 'Facility was not found');
  await requireBranch(context, existing.branchId);
  if (input.parentId !== undefined) {
    await assertParentHierarchy(context, existing.branchId, existing.id, input.parentId);
  }
  if (input.facilityTypeId) {
    const type = await withSqliteRetry(() =>
      prisma.facilityType.findFirst({
        where: {
          id: input.facilityTypeId ?? undefined,
          organizationId: context.user.organizationId,
          isActive: true,
        },
      }),
    );
    if (!type) throw maintenanceError(404, 'type_not_found', 'Facility type was not found');
  }
  if (input.classroomId) {
    const classroom = await withSqliteRetry(() =>
      prisma.classroom.findFirst({
        where: {
          id: input.classroomId ?? undefined,
          organizationId: context.user.organizationId,
          branchId: existing.branchId,
          isActive: true,
        },
      }),
    );
    if (!classroom) throw maintenanceError(404, 'classroom_not_found', 'Classroom was not found');
  }
  if (input.departmentId) {
    const department = await withSqliteRetry(() =>
      prisma.hrDepartment.findFirst({
        where: {
          id: input.departmentId ?? undefined,
          organizationId: context.user.organizationId,
          branchId: existing.branchId,
          isActive: true,
        },
      }),
    );
    if (!department)
      throw maintenanceError(404, 'department_not_found', 'Department was not found');
  }
  await assertEmployee(context, existing.branchId, input.responsibleEmployeeId);
  if (
    input.status &&
    !FACILITY_STATUSES.includes(input.status as (typeof FACILITY_STATUSES)[number])
  ) {
    throw maintenanceError(400, 'invalid_status', 'Facility status is not valid');
  }
  if (input.status === 'AVAILABLE') {
    const restriction = await withSqliteRetry(() =>
      prisma.facilityRestriction.findFirst({
        where: {
          organizationId: context.user.organizationId,
          facilityId: existing.id,
          status: 'ACTIVE',
        },
      }),
    );
    if (restriction) {
      throw maintenanceError(
        409,
        'restriction_active',
        'Clear the active safety restriction before marking the facility available',
      );
    }
  }
  const facility = await withSqliteRetry(() =>
    prisma.facility.update({
      where: { id: existing.id },
      data: {
        nameEn: input.nameEn,
        nameAr: input.nameAr,
        facilityTypeId: input.facilityTypeId,
        parentId: input.parentId,
        classroomId: input.classroomId,
        building: input.building,
        floor: input.floor,
        zone: input.zone,
        roomNumber: input.roomNumber,
        location: input.location,
        capacity: input.capacity,
        status: input.status,
        departmentId: input.departmentId,
        responsibleEmployeeId: input.responsibleEmployeeId,
        description: input.description,
        isActive: input.isActive,
        updatedBy: context.user.id,
      },
      include: facilityInclude,
    }),
  );
  await recordMaintenanceEvent(prisma, {
    context,
    branchId: facility.branchId,
    entityType: 'facility',
    entityId: facility.id,
    action: 'facilities.facility.updated',
    details: { status: facility.status },
  });
  return facility;
}

export async function createFacilityComponent(
  context: AuthContext,
  input: {
    facilityId: string;
    code: string;
    nameEn: string;
    nameAr: string;
    componentType: string;
    fixedAssetId?: string | null;
    installationDate?: string | null;
    manufacturer?: string | null;
    model?: string | null;
    serialNumber?: string | null;
    status?: string;
    inspectionRequirements?: string | null;
    warrantyStart?: string | null;
    warrantyEnd?: string | null;
    notes?: string | null;
  },
) {
  assertPermission(context, FACILITIES_PERMISSIONS.manage);
  const facility = await withSqliteRetry(() =>
    prisma.facility.findFirst({
      where: { id: input.facilityId ?? undefined, organizationId: context.user.organizationId },
    }),
  );
  if (!facility) throw maintenanceError(404, 'facility_not_found', 'Facility was not found');
  await requireBranch(context, facility.branchId);
  if (input.fixedAssetId) {
    const asset = await withSqliteRetry(() =>
      prisma.fixedAsset.findFirst({
        where: {
          id: input.fixedAssetId ?? undefined,
          organizationId: context.user.organizationId,
          branchId: facility.branchId,
        },
      }),
    );
    if (!asset) throw maintenanceError(404, 'asset_not_found', 'Fixed asset was not found');
  }
  const component = await withSqliteRetry(() =>
    prisma.facilityComponent.create({
      data: {
        organizationId: context.user.organizationId,
        branchId: facility.branchId,
        facilityId: facility.id,
        code: input.code.toUpperCase(),
        nameEn: input.nameEn,
        nameAr: input.nameAr,
        componentType: input.componentType,
        fixedAssetId: input.fixedAssetId ?? null,
        installationDate: input.installationDate ? parseDate(input.installationDate) : null,
        manufacturer: input.manufacturer ?? null,
        model: input.model ?? null,
        serialNumber: input.serialNumber ?? null,
        status: input.status ?? 'OPERATIONAL',
        inspectionRequirements: input.inspectionRequirements ?? null,
        warrantyStart: input.warrantyStart ? parseDate(input.warrantyStart) : null,
        warrantyEnd: input.warrantyEnd ? parseDate(input.warrantyEnd) : null,
        notes: input.notes ?? null,
        createdBy: context.user.id,
      },
    }),
  );
  await recordMaintenanceEvent(prisma, {
    context,
    branchId: facility.branchId,
    entityType: 'facility_component',
    entityId: component.id,
    action: 'facilities.component.created',
  });
  return component;
}

export async function recordFacilityRestriction(
  context: AuthContext,
  input: {
    facilityId: string;
    componentId?: string | null;
    restrictionType: string;
    reason: string;
    startsAt?: string | null;
    endsAt?: string | null;
  },
) {
  assertPermission(context, FACILITIES_PERMISSIONS.restrictionRecord);
  const facility = await withSqliteRetry(() =>
    prisma.facility.findFirst({
      where: { id: input.facilityId ?? undefined, organizationId: context.user.organizationId },
    }),
  );
  if (!facility) throw maintenanceError(404, 'facility_not_found', 'Facility was not found');
  await requireBranch(context, facility.branchId);
  if (input.componentId) {
    const component = await withSqliteRetry(() =>
      prisma.facilityComponent.findFirst({
        where: {
          id: input.componentId ?? undefined,
          organizationId: context.user.organizationId,
          branchId: facility.branchId,
          facilityId: facility.id,
        },
      }),
    );
    if (!component) throw maintenanceError(404, 'component_not_found', 'Component was not found');
  }
  const restriction = await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const created = await tx.facilityRestriction.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: facility.branchId,
          facilityId: facility.id,
          componentId: input.componentId ?? null,
          restrictionType: input.restrictionType,
          reason: input.reason,
          status: 'ACTIVE',
          startsAt: input.startsAt ? parseDate(input.startsAt) : new Date(),
          endsAt: input.endsAt ? parseDate(input.endsAt) : null,
          recordedBy: context.user.id,
        },
      });
      await tx.facility.update({
        where: { id: facility.id },
        data: {
          status:
            input.restrictionType === 'UNAVAILABLE' ? 'TEMPORARILY_UNAVAILABLE' : 'RESTRICTED',
          updatedBy: context.user.id,
        },
      });
      if (input.componentId) {
        await tx.facilityComponent.update({
          where: { id: input.componentId ?? undefined },
          data: { status: 'RESTRICTED', updatedBy: context.user.id },
        });
      }
      await recordMaintenanceEvent(tx, {
        context,
        branchId: facility.branchId,
        entityType: 'facility_restriction',
        entityId: created.id,
        action: 'facilities.restriction.recorded',
        details: { facilityId: facility.id, restrictionType: input.restrictionType },
      });
      return created;
    }),
  );
  return restriction;
}

export async function clearFacilityRestriction(
  context: AuthContext,
  restrictionId: string,
  reason: string,
) {
  assertPermission(context, FACILITIES_PERMISSIONS.restrictionClear);
  if (!reason.trim())
    throw maintenanceError(400, 'reason_required', 'A clearance reason is required');
  const restriction = await withSqliteRetry(() =>
    prisma.facilityRestriction.findFirst({
      where: { id: restrictionId, organizationId: context.user.organizationId },
    }),
  );
  if (!restriction)
    throw maintenanceError(404, 'restriction_not_found', 'Restriction was not found');
  await requireBranch(context, restriction.branchId);
  if (restriction.status !== 'ACTIVE') {
    throw maintenanceError(409, 'invalid_transition', 'Restriction is already cleared');
  }
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const cleared = await tx.facilityRestriction.update({
        where: { id: restriction.id },
        data: {
          status: 'CLEARED',
          clearedBy: context.user.id,
          clearedAt: new Date(),
          clearanceReason: reason,
        },
      });
      const other = await tx.facilityRestriction.count({
        where: {
          organizationId: restriction.organizationId,
          facilityId: restriction.facilityId,
          status: 'ACTIVE',
          id: { not: restriction.id },
        },
      });
      if (other === 0) {
        await tx.facility.update({
          where: { id: restriction.facilityId },
          data: { status: 'AVAILABLE', updatedBy: context.user.id },
        });
        if (restriction.componentId) {
          await tx.facilityComponent.update({
            where: { id: restriction.componentId },
            data: { status: 'OPERATIONAL', updatedBy: context.user.id },
          });
        }
      }
      await recordMaintenanceEvent(tx, {
        context,
        branchId: restriction.branchId,
        entityType: 'facility_restriction',
        entityId: restriction.id,
        action: 'facilities.restriction.cleared',
        reason,
        details: { facilityId: restriction.facilityId },
      });
      return cleared;
    }),
  );
}

export async function recordFacilityDowntime(
  context: AuthContext,
  input: {
    facilityId: string;
    startAt: string;
    endAt?: string | null;
    reason: string;
    operationalImpact?: string | null;
    workOrderId?: string | null;
  },
) {
  assertPermission(context, FACILITIES_PERMISSIONS.availabilityManage);
  const facility = await withSqliteRetry(() =>
    prisma.facility.findFirst({
      where: { id: input.facilityId ?? undefined, organizationId: context.user.organizationId },
    }),
  );
  if (!facility) throw maintenanceError(404, 'facility_not_found', 'Facility was not found');
  await requireBranch(context, facility.branchId);
  const downtime = await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const created = await tx.facilityDowntime.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: facility.branchId,
          facilityId: facility.id,
          workOrderId: input.workOrderId ?? null,
          startAt: parseDate(input.startAt),
          endAt: input.endAt ? parseDate(input.endAt) : null,
          reason: input.reason,
          operationalImpact: input.operationalImpact ?? null,
          responsibleUserId: context.user.id,
        },
      });
      await tx.facility.update({
        where: { id: facility.id },
        data: { status: 'UNDER_MAINTENANCE', updatedBy: context.user.id },
      });
      await recordMaintenanceEvent(tx, {
        context,
        branchId: facility.branchId,
        entityType: 'facility_downtime',
        entityId: created.id,
        action: 'facilities.downtime.recorded',
        details: { facilityId: facility.id },
      });
      return created;
    }),
  );
  return downtime;
}

export async function closeFacilityDowntime(context: AuthContext, downtimeId: string) {
  assertPermission(context, FACILITIES_PERMISSIONS.availabilityManage);
  const downtime = await withSqliteRetry(() =>
    prisma.facilityDowntime.findFirst({
      where: { id: downtimeId, organizationId: context.user.organizationId },
    }),
  );
  if (!downtime) throw maintenanceError(404, 'downtime_not_found', 'Downtime record was not found');
  await requireBranch(context, downtime.branchId);
  if (downtime.endAt)
    throw maintenanceError(409, 'invalid_transition', 'Downtime is already closed');
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const updated = await tx.facilityDowntime.update({
        where: { id: downtime.id },
        data: { endAt: new Date() },
      });
      const open = await tx.facilityDowntime.count({
        where: { facilityId: downtime.facilityId, endAt: null, id: { not: downtime.id } },
      });
      if (open === 0) {
        await tx.facility.update({
          where: { id: downtime.facilityId },
          data: { status: 'AVAILABLE', updatedBy: context.user.id },
        });
      }
      await recordMaintenanceEvent(tx, {
        context,
        branchId: downtime.branchId,
        entityType: 'facility_downtime',
        entityId: downtime.id,
        action: 'facilities.downtime.closed',
      });
      return updated;
    }),
  );
}

export async function updateFacilityAvailability(
  context: AuthContext,
  facilityId: string,
  status: string,
  reason: string,
) {
  assertPermission(context, FACILITIES_PERMISSIONS.availabilityManage);
  if (!FACILITY_STATUSES.includes(status as (typeof FACILITY_STATUSES)[number])) {
    throw maintenanceError(400, 'invalid_status', 'Facility status is not valid');
  }
  const facility = await withSqliteRetry(() =>
    prisma.facility.findFirst({
      where: { id: facilityId, organizationId: context.user.organizationId },
    }),
  );
  if (!facility) throw maintenanceError(404, 'facility_not_found', 'Facility was not found');
  await requireBranch(context, facility.branchId);
  if (status === 'AVAILABLE') {
    const restriction = await withSqliteRetry(() =>
      prisma.facilityRestriction.findFirst({
        where: { facilityId: facility.id, status: 'ACTIVE' },
      }),
    );
    if (restriction) {
      throw maintenanceError(
        409,
        'restriction_active',
        'Clear the active safety restriction before marking the facility available',
      );
    }
  }
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const updated = await tx.facility.update({
        where: { id: facility.id },
        data: { status, updatedBy: context.user.id },
      });
      await recordMaintenanceEvent(tx, {
        context,
        branchId: facility.branchId,
        entityType: 'facility',
        entityId: facility.id,
        action: 'facilities.availability.updated',
        reason,
        fromStatus: facility.status,
        toStatus: status,
      });
      return updated;
    }),
  );
}

export async function listFacilityAvailability(
  context: AuthContext,
  query: { branchId?: string; from?: string; to?: string } = {},
) {
  assertPermission(context, FACILITIES_PERMISSIONS.view);
  if (query.branchId) await requireBranch(context, query.branchId);
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  const dateFilter = dateRangeFilter(query.from, query.to);
  return withSqliteRetry(() =>
    prisma.facility.findMany({
      where: {
        organizationId: context.user.organizationId,
        branchId: { in: branchIds },
        isActive: true,
      },
      include: {
        facilityType: true,
        restrictions: { where: { status: 'ACTIVE' }, orderBy: { startsAt: 'desc' } },
        downtime: {
          where: dateFilter ? { startAt: dateFilter } : { endAt: null },
          orderBy: { startAt: 'desc' },
          take: 20,
        },
      },
      orderBy: [{ status: 'asc' }, { code: 'asc' }],
      take: 500,
    }),
  );
}
