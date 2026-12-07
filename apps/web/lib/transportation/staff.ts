import 'server-only';
import type { z } from 'zod';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import type { AuthContext } from '../security/session';
import { TRANSPORTATION_AUDIT_ACTIONS, TRANSPORTATION_PERMISSIONS } from './constants';
import type { staffSchema, staffUpdateSchema, staffVehicleAssignmentSchema } from './schemas';
import {
  accessibleBranchIds,
  recordTransportationAudit,
  requireBranch,
  transportationError,
} from './shared';

type StaffInput = z.infer<typeof staffSchema>;
type StaffUpdateInput = z.infer<typeof staffUpdateSchema>;
type StaffVehicleAssignmentInput = z.infer<typeof staffVehicleAssignmentSchema>;

function assertManage(context: AuthContext) {
  if (!hasPermission(context, TRANSPORTATION_PERMISSIONS.staffManage)) {
    throw transportationError(403, 'forbidden', 'You cannot manage transportation staff');
  }
}

export async function listTransportationStaff(
  context: AuthContext,
  query: { branchId?: string; staffType?: string; search?: string } = {},
) {
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  return withSqliteRetry(() =>
    prisma.transportationStaff.findMany({
      where: {
        organizationId: context.user.organizationId,
        branchId: { in: branchIds },
        ...(query.staffType ? { staffType: query.staffType } : {}),
        ...(query.search
          ? {
              OR: [
                { employeeReference: { contains: query.search } },
                { licenseNumber: { contains: query.search } },
                { user: { nameEn: { contains: query.search } } },
                { user: { nameAr: { contains: query.search } } },
              ],
            }
          : {}),
      },
      include: {
        user: { select: { id: true, nameEn: true, nameAr: true, email: true, isActive: true } },
        branch: true,
        vehicleAssignments: {
          where: { assignedTo: null },
          include: { vehicle: true },
          orderBy: { assignedFrom: 'desc' },
        },
      },
      orderBy: [{ staffType: 'asc' }, { createdAt: 'asc' }],
    }),
  );
}

export async function getTransportationStaff(context: AuthContext, staffId: string) {
  const staff = await withSqliteRetry(() =>
    prisma.transportationStaff.findFirst({
      where: { id: staffId, organizationId: context.user.organizationId },
      include: {
        user: { select: { id: true, nameEn: true, nameAr: true, email: true, isActive: true } },
        branch: true,
        vehicleAssignments: {
          include: { vehicle: true },
          orderBy: { assignedFrom: 'desc' },
          take: 50,
        },
        routesAsDriver: true,
        routesAsSupervisor: true,
      },
    }),
  );
  if (!staff)
    throw transportationError(404, 'staff_not_found', 'Transportation staff was not found');
  await requireBranch(context, staff.branchId);
  return staff;
}

async function assertUserEligible(
  context: AuthContext,
  userId: string,
  branchId: string,
  client = prisma,
) {
  const user = await client.user.findFirst({
    where: { id: userId, organizationId: context.user.organizationId, isActive: true },
    include: { branchAccess: true },
  });
  if (!user) throw transportationError(404, 'user_not_found', 'User was not found');
  if (!user.allBranches && !user.branchAccess.some((access) => access.branchId === branchId)) {
    throw transportationError(
      409,
      'user_branch_access_missing',
      'The selected user does not have access to this branch',
    );
  }
  return user;
}

export async function createTransportationStaff(context: AuthContext, input: StaffInput) {
  assertManage(context);
  await requireBranch(context, input.branchId);
  await assertUserEligible(context, input.userId, input.branchId);
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const staff = await tx.transportationStaff.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          userId: input.userId,
          staffType: input.staffType,
          employeeReference: input.employeeReference ?? null,
          licenseNumber: input.licenseNumber ?? null,
          licenseClass: input.licenseClass ?? null,
          licenseExpiry: input.licenseExpiry ?? null,
          contactPhone: input.contactPhone ?? null,
          status: input.status ?? 'ACTIVE',
          notes: input.notes ?? null,
          createdBy: context.user.id,
        },
      });
      await recordTransportationAudit(tx, {
        context,
        branchId: staff.branchId,
        action: TRANSPORTATION_AUDIT_ACTIONS.staffCreated,
        entityType: 'transportation_staff',
        entityId: staff.id,
        details: { userId: staff.userId, staffType: staff.staffType },
      });
      return staff;
    }),
  );
}

export async function updateTransportationStaff(context: AuthContext, input: StaffUpdateInput) {
  assertManage(context);
  const existing = await getTransportationStaff(context, input.id);
  if (input.branchId && input.branchId !== existing.branchId) {
    await requireBranch(context, input.branchId);
    await assertUserEligible(context, existing.userId, input.branchId);
  }
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const staff = await tx.transportationStaff.update({
        where: { id: existing.id },
        data: {
          branchId: input.branchId,
          employeeReference: input.employeeReference,
          licenseNumber: input.licenseNumber,
          licenseClass: input.licenseClass,
          licenseExpiry: input.licenseExpiry,
          contactPhone: input.contactPhone,
          status: input.status,
          notes: input.notes,
          updatedBy: context.user.id,
        },
      });
      await recordTransportationAudit(tx, {
        context,
        branchId: staff.branchId,
        action: TRANSPORTATION_AUDIT_ACTIONS.staffUpdated,
        entityType: 'transportation_staff',
        entityId: staff.id,
        details: { status: staff.status },
      });
      return staff;
    }),
  );
}

export async function assignStaffToVehicle(
  context: AuthContext,
  input: StaffVehicleAssignmentInput,
) {
  assertManage(context);
  const staff = await getTransportationStaff(context, input.staffId);
  const vehicle = await withSqliteRetry(() =>
    prisma.transportationVehicle.findFirst({
      where: {
        id: input.vehicleId,
        organizationId: context.user.organizationId,
        branchId: staff.branchId,
      },
    }),
  );
  if (!vehicle) throw transportationError(404, 'vehicle_not_found', 'Vehicle was not found');
  if (vehicle.status !== 'ACTIVE') {
    throw transportationError(
      409,
      'vehicle_not_available',
      'Only an active vehicle can be assigned',
    );
  }
  if (input.assignedTo && input.assignedTo <= input.assignedFrom) {
    throw transportationError(
      400,
      'invalid_assignment_period',
      'Assignment end must be after start',
    );
  }
  const overlap = await withSqliteRetry(() =>
    prisma.transportationStaffVehicleAssignment.findFirst({
      where: {
        organizationId: context.user.organizationId,
        staffId: staff.id,
        OR: [
          { assignedTo: null },
          {
            assignedFrom: { lte: input.assignedTo ?? new Date('9999-12-31') },
            assignedTo: { gte: input.assignedFrom },
          },
        ],
      },
    }),
  );
  if (overlap) {
    throw transportationError(
      409,
      'staff_assignment_overlap',
      'The staff member already has an overlapping vehicle assignment',
    );
  }
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const assignment = await tx.transportationStaffVehicleAssignment.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: staff.branchId,
          staffId: staff.id,
          vehicleId: vehicle.id,
          assignedFrom: input.assignedFrom,
          assignedTo: input.assignedTo ?? null,
          reason: input.reason,
          assignedBy: context.user.id,
        },
      });
      await recordTransportationAudit(tx, {
        context,
        branchId: staff.branchId,
        action: TRANSPORTATION_AUDIT_ACTIONS.staffAssigned,
        entityType: 'transportation_staff_vehicle_assignment',
        entityId: assignment.id,
        details: { staffId: staff.id, vehicleId: vehicle.id },
      });
      return assignment;
    }),
  );
}

export async function listStaffAssignments(
  context: AuthContext,
  query: { branchId?: string; staffId?: string; vehicleId?: string } = {},
) {
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  return withSqliteRetry(() =>
    prisma.transportationStaffVehicleAssignment.findMany({
      where: {
        organizationId: context.user.organizationId,
        branchId: { in: branchIds },
        ...(query.staffId ? { staffId: query.staffId } : {}),
        ...(query.vehicleId ? { vehicleId: query.vehicleId } : {}),
      },
      include: {
        staff: { include: { user: { select: { nameEn: true, nameAr: true } } } },
        vehicle: true,
      },
      orderBy: { assignedFrom: 'desc' },
      take: 200,
    }),
  );
}
