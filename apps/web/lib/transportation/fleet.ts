import 'server-only';
import type { z } from 'zod';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import type { AuthContext } from '../security/session';
import { TRANSPORTATION_AUDIT_ACTIONS, TRANSPORTATION_PERMISSIONS } from './constants';
import type {
  maintenanceSchema,
  maintenanceUpdateSchema,
  vehicleDocumentSchema,
  vehicleSchema,
  vehicleStatusSchema,
  vehicleUpdateSchema,
} from './schemas';
import {
  accessibleBranchIds,
  getVehicle,
  recordTransportationAudit,
  requireBranch,
  transportationError,
} from './shared';

type VehicleInput = z.infer<typeof vehicleSchema>;
type VehicleUpdateInput = z.infer<typeof vehicleUpdateSchema>;
type VehicleStatusInput = z.infer<typeof vehicleStatusSchema>;
type VehicleDocumentInput = z.infer<typeof vehicleDocumentSchema>;
type MaintenanceInput = z.infer<typeof maintenanceSchema>;
type MaintenanceUpdateInput = z.infer<typeof maintenanceUpdateSchema>;

function assertManage(context: AuthContext) {
  if (!hasPermission(context, TRANSPORTATION_PERMISSIONS.vehiclesManage)) {
    throw transportationError(403, 'forbidden', 'You cannot manage transportation vehicles');
  }
}

export async function listVehicles(
  context: AuthContext,
  query: { branchId?: string; status?: string; search?: string } = {},
) {
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  return withSqliteRetry(() =>
    prisma.transportationVehicle.findMany({
      where: {
        organizationId: context.user.organizationId,
        branchId: { in: branchIds },
        ...(query.status ? { status: query.status } : {}),
        ...(query.search
          ? {
              OR: [
                { vehicleNumber: { contains: query.search } },
                { registrationPlate: { contains: query.search } },
                { vehicleType: { contains: query.search } },
              ],
            }
          : {}),
      },
      include: {
        branch: true,
        _count: { select: { documents: true, maintenance: true, trips: true } },
      },
      orderBy: [{ branchId: 'asc' }, { vehicleNumber: 'asc' }],
    }),
  );
}

export async function getVehicleDetail(context: AuthContext, vehicleId: string) {
  const vehicle = await getVehicle(context, vehicleId);
  return withSqliteRetry(() =>
    prisma.transportationVehicle.findUnique({
      where: { id: vehicle.id },
      include: {
        branch: true,
        statusHistory: { orderBy: { createdAt: 'desc' }, take: 50 },
        documents: { include: { attachment: true }, orderBy: { createdAt: 'desc' } },
        maintenance: { orderBy: { maintenanceDate: 'desc' }, take: 50 },
        defaultRoutes: { where: { status: 'ACTIVE' }, orderBy: { code: 'asc' } },
        trips: {
          orderBy: { serviceDate: 'desc' },
          take: 20,
          include: { route: true },
        },
      },
    }),
  );
}

export async function createVehicle(context: AuthContext, input: VehicleInput) {
  assertManage(context);
  await requireBranch(context, input.branchId);
  const status = input.status ?? 'ACTIVE';
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const vehicle = await tx.transportationVehicle.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          vehicleNumber: input.vehicleNumber.trim(),
          registrationPlate: input.registrationPlate.trim(),
          vehicleType: input.vehicleType.trim(),
          manufacturer: input.manufacturer ?? null,
          model: input.model ?? null,
          modelYear: input.modelYear ?? null,
          passengerCapacity: input.passengerCapacity,
          status,
          registrationExpiry: input.registrationExpiry ?? null,
          insuranceExpiry: input.insuranceExpiry ?? null,
          inspectionExpiry: input.inspectionExpiry ?? null,
          maintenanceNotes: input.maintenanceNotes ?? null,
          notes: input.notes ?? null,
          createdBy: context.user.id,
        },
      });
      await tx.transportationVehicleStatusHistory.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: vehicle.branchId,
          vehicleId: vehicle.id,
          fromStatus: null,
          toStatus: status,
          reason: 'Vehicle registered',
          changedBy: context.user.id,
        },
      });
      await recordTransportationAudit(tx, {
        context,
        branchId: vehicle.branchId,
        action: TRANSPORTATION_AUDIT_ACTIONS.vehicleCreated,
        entityType: 'transportation_vehicle',
        entityId: vehicle.id,
        details: { vehicleNumber: vehicle.vehicleNumber, status },
      });
      return vehicle;
    }),
  );
}

export async function updateVehicle(context: AuthContext, input: VehicleUpdateInput) {
  assertManage(context);
  const existing = await getVehicle(context, input.id);
  await requireBranch(context, existing.branchId);
  if (input.branchId && input.branchId !== existing.branchId) {
    await requireBranch(context, input.branchId);
  }
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const vehicle = await tx.transportationVehicle.update({
        where: { id: existing.id },
        data: {
          branchId: input.branchId ?? existing.branchId,
          vehicleNumber: input.vehicleNumber?.trim(),
          registrationPlate: input.registrationPlate?.trim(),
          vehicleType: input.vehicleType?.trim(),
          manufacturer: input.manufacturer,
          model: input.model,
          modelYear: input.modelYear,
          passengerCapacity: input.passengerCapacity,
          status: input.status,
          registrationExpiry: input.registrationExpiry,
          insuranceExpiry: input.insuranceExpiry,
          inspectionExpiry: input.inspectionExpiry,
          maintenanceNotes: input.maintenanceNotes,
          notes: input.notes,
          updatedBy: context.user.id,
        },
      });
      if (input.status && input.status !== existing.status) {
        await tx.transportationVehicleStatusHistory.create({
          data: {
            organizationId: context.user.organizationId,
            branchId: vehicle.branchId,
            vehicleId: vehicle.id,
            fromStatus: existing.status,
            toStatus: input.status,
            reason: 'Vehicle updated',
            changedBy: context.user.id,
          },
        });
      }
      await recordTransportationAudit(tx, {
        context,
        branchId: vehicle.branchId,
        action: TRANSPORTATION_AUDIT_ACTIONS.vehicleUpdated,
        entityType: 'transportation_vehicle',
        entityId: vehicle.id,
        details: { status: vehicle.status },
      });
      return vehicle;
    }),
  );
}

export async function changeVehicleStatus(
  context: AuthContext,
  vehicleId: string,
  input: VehicleStatusInput,
) {
  assertManage(context);
  const existing = await getVehicle(context, vehicleId);
  if (input.status === existing.status) return existing;
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const vehicle = await tx.transportationVehicle.update({
        where: { id: existing.id },
        data: { status: input.status, updatedBy: context.user.id },
      });
      await tx.transportationVehicleStatusHistory.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: existing.branchId,
          vehicleId: existing.id,
          fromStatus: existing.status,
          toStatus: input.status,
          reason: input.reason,
          changedBy: context.user.id,
        },
      });
      await recordTransportationAudit(tx, {
        context,
        branchId: existing.branchId,
        action: TRANSPORTATION_AUDIT_ACTIONS.vehicleStatusChanged,
        entityType: 'transportation_vehicle',
        entityId: existing.id,
        details: { fromStatus: existing.status, toStatus: input.status, reason: input.reason },
      });
      return vehicle;
    }),
  );
}

export async function addVehicleDocument(
  context: AuthContext,
  vehicleId: string,
  input: VehicleDocumentInput,
) {
  assertManage(context);
  const vehicle = await getVehicle(context, vehicleId);
  const attachment = await withSqliteRetry(() =>
    prisma.attachment.findFirst({
      where: {
        id: input.attachmentId,
        organizationId: context.user.organizationId,
        OR: [{ branchId: null }, { branchId: vehicle.branchId }],
      },
    }),
  );
  if (!attachment)
    throw transportationError(404, 'attachment_not_found', 'Attachment was not found');
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const document = await tx.transportationVehicleDocument.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: vehicle.branchId,
          vehicleId: vehicle.id,
          attachmentId: attachment.id,
          documentType: input.documentType,
          expiresAt: input.expiresAt ?? null,
          notes: input.notes ?? null,
          uploadedBy: context.user.id,
        },
      });
      await recordTransportationAudit(tx, {
        context,
        branchId: vehicle.branchId,
        action: TRANSPORTATION_AUDIT_ACTIONS.vehicleDocumentAdded,
        entityType: 'transportation_vehicle_document',
        entityId: document.id,
        details: { vehicleId: vehicle.id, documentType: document.documentType },
      });
      return document;
    }),
  );
}

export async function listMaintenance(
  context: AuthContext,
  query: { branchId?: string; vehicleId?: string } = {},
) {
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  return withSqliteRetry(() =>
    prisma.transportationVehicleMaintenance.findMany({
      where: {
        organizationId: context.user.organizationId,
        branchId: { in: branchIds },
        ...(query.vehicleId ? { vehicleId: query.vehicleId } : {}),
      },
      include: { vehicle: true, branch: true },
      orderBy: { maintenanceDate: 'desc' },
      take: 200,
    }),
  );
}

export async function createMaintenance(context: AuthContext, input: MaintenanceInput) {
  assertManage(context);
  await requireBranch(context, input.branchId);
  const vehicle = await getVehicle(context, input.vehicleId);
  if (vehicle.branchId !== input.branchId) {
    throw transportationError(409, 'vehicle_branch_mismatch', 'Vehicle belongs to another branch');
  }
  if (
    input.unavailableFrom &&
    input.unavailableTo &&
    input.unavailableTo <= input.unavailableFrom
  ) {
    throw transportationError(400, 'invalid_unavailability', 'Unavailable end must be after start');
  }
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const maintenance = await tx.transportationVehicleMaintenance.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          vehicleId: vehicle.id,
          maintenanceType: input.maintenanceType,
          status: input.status ?? 'COMPLETED',
          maintenanceDate: input.maintenanceDate,
          mileage: input.mileage ?? null,
          costMinor: input.costMinor ?? null,
          currencyCode: input.currencyCode ?? null,
          serviceProvider: input.serviceProvider ?? null,
          nextMaintenanceDate: input.nextMaintenanceDate ?? null,
          unavailableFrom: input.unavailableFrom ?? null,
          unavailableTo: input.unavailableTo ?? null,
          notes: input.notes ?? null,
          createdBy: context.user.id,
        },
      });
      await recordTransportationAudit(tx, {
        context,
        branchId: input.branchId,
        action: TRANSPORTATION_AUDIT_ACTIONS.maintenanceCreated,
        entityType: 'transportation_vehicle_maintenance',
        entityId: maintenance.id,
        details: { vehicleId: vehicle.id, type: maintenance.maintenanceType },
      });
      return maintenance;
    }),
  );
}

export async function updateMaintenance(context: AuthContext, input: MaintenanceUpdateInput) {
  assertManage(context);
  const existing = await withSqliteRetry(() =>
    prisma.transportationVehicleMaintenance.findFirst({
      where: { id: input.id, organizationId: context.user.organizationId },
    }),
  );
  if (!existing)
    throw transportationError(404, 'maintenance_not_found', 'Maintenance record was not found');
  await requireBranch(context, existing.branchId);
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const maintenance = await tx.transportationVehicleMaintenance.update({
        where: { id: existing.id },
        data: {
          maintenanceType: input.maintenanceType,
          status: input.status,
          maintenanceDate: input.maintenanceDate,
          mileage: input.mileage,
          costMinor: input.costMinor,
          currencyCode: input.currencyCode,
          serviceProvider: input.serviceProvider,
          nextMaintenanceDate: input.nextMaintenanceDate,
          unavailableFrom: input.unavailableFrom,
          unavailableTo: input.unavailableTo,
          notes: input.notes,
          updatedBy: context.user.id,
        },
      });
      await recordTransportationAudit(tx, {
        context,
        branchId: maintenance.branchId,
        action: TRANSPORTATION_AUDIT_ACTIONS.maintenanceUpdated,
        entityType: 'transportation_vehicle_maintenance',
        entityId: maintenance.id,
        details: { status: maintenance.status },
      });
      return maintenance;
    }),
  );
}
