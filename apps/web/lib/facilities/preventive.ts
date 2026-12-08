import 'server-only';
import type { Prisma } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import { FREQUENCY_DAYS, MAINTENANCE_PERMISSIONS, PREVENTIVE_FREQUENCIES } from './constants';
import {
  accessibleBranchIds,
  addDays,
  assertPermission,
  dateOnly,
  dateRangeFilter,
  getMaintenanceSetting,
  maintenanceError,
  nextFacilityNumber,
  parseDate,
  recordMaintenanceEvent,
  requireBranch,
} from './shared';

const planInclude = {
  facility: { select: { id: true, code: true, nameEn: true, nameAr: true } },
  component: { select: { id: true, code: true, nameEn: true, nameAr: true } },
  fixedAsset: { select: { id: true, assetNumber: true, nameEn: true, nameAr: true } },
  category: true,
  team: { select: { id: true, code: true, nameEn: true, nameAr: true } },
  checklistTemplate: { include: { items: { orderBy: { sequence: 'asc' as const } } } },
  occurrences: { orderBy: { dueDate: 'desc' as const }, take: 20 },
} satisfies Prisma.PreventivePlanInclude;

const inspectionInclude = {
  template: { select: { id: true, code: true, nameEn: true, nameAr: true } },
  facility: { select: { id: true, code: true, nameEn: true, nameAr: true } },
  component: { select: { id: true, code: true, nameEn: true, nameAr: true } },
  fixedAsset: { select: { id: true, assetNumber: true, nameEn: true, nameAr: true } },
  workOrder: { select: { id: true, workOrderNumber: true, status: true } },
  inspector: { select: { id: true, employeeNumber: true, nameEn: true, nameAr: true } },
  items: { orderBy: { sequence: 'asc' as const } },
} satisfies Prisma.MaintenanceInspectionInclude;

export async function listPreventivePlans(
  context: AuthContext,
  query: { branchId?: string; active?: boolean; search?: string } = {},
) {
  assertPermission(context, MAINTENANCE_PERMISSIONS.workOrderView);
  if (query.branchId) await requireBranch(context, query.branchId);
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  return withSqliteRetry(() =>
    prisma.preventivePlan.findMany({
      where: {
        organizationId: context.user.organizationId,
        branchId: { in: branchIds },
        ...(query.active === undefined ? {} : { isActive: query.active }),
        ...(query.search
          ? {
              OR: [
                { planNumber: { contains: query.search } },
                { title: { contains: query.search } },
                { taskDescription: { contains: query.search } },
              ],
            }
          : {}),
      },
      include: planInclude,
      orderBy: [{ nextDueDate: 'asc' }],
      take: 500,
    }),
  );
}

export async function createPreventivePlan(
  context: AuthContext,
  input: {
    branchId: string;
    facilityId?: string | null;
    componentId?: string | null;
    fixedAssetId?: string | null;
    categoryId: string;
    title: string;
    taskDescription: string;
    frequency: string;
    intervalDays?: number | null;
    lastCompletedDate?: string | null;
    nextDueDate: string;
    teamId?: string | null;
    checklistTemplateId?: string | null;
    estimatedMinutes?: number | null;
    requiredMaterialsNotes?: string | null;
    approvalRequired?: boolean;
  },
) {
  assertPermission(context, MAINTENANCE_PERMISSIONS.preventiveManage);
  await requireBranch(context, input.branchId);
  if (
    !PREVENTIVE_FREQUENCIES.includes(input.frequency as (typeof PREVENTIVE_FREQUENCIES)[number])
  ) {
    throw maintenanceError(400, 'invalid_frequency', 'Preventive frequency is not valid');
  }
  if (input.frequency === 'CUSTOM' && (!input.intervalDays || input.intervalDays <= 0)) {
    throw maintenanceError(400, 'interval_required', 'Custom frequency requires interval days');
  }
  if (!input.facilityId && !input.fixedAssetId && !input.componentId) {
    throw maintenanceError(400, 'target_required', 'A facility, component, or asset is required');
  }
  const organizationId = context.user.organizationId;
  const [category, setting] = await Promise.all([
    withSqliteRetry(() =>
      prisma.maintenanceCategory.findFirst({
        where: { id: input.categoryId ?? undefined, organizationId, isActive: true },
      }),
    ),
    getMaintenanceSetting(context, input.branchId),
  ]);
  if (!category)
    throw maintenanceError(404, 'category_not_found', 'Maintenance category was not found');
  if (input.facilityId) {
    const facility = await withSqliteRetry(() =>
      prisma.facility.findFirst({
        where: {
          id: input.facilityId ?? undefined,
          organizationId,
          branchId: input.branchId,
          isActive: true,
        },
      }),
    );
    if (!facility) throw maintenanceError(404, 'facility_not_found', 'Facility was not found');
  }
  if (input.componentId) {
    const component = await withSqliteRetry(() =>
      prisma.facilityComponent.findFirst({
        where: {
          id: input.componentId ?? undefined,
          organizationId,
          branchId: input.branchId,
          ...(input.facilityId ? { facilityId: input.facilityId } : {}),
        },
      }),
    );
    if (!component) throw maintenanceError(404, 'component_not_found', 'Component was not found');
  }
  if (input.fixedAssetId) {
    const asset = await withSqliteRetry(() =>
      prisma.fixedAsset.findFirst({
        where: { id: input.fixedAssetId ?? undefined, organizationId, branchId: input.branchId },
      }),
    );
    if (!asset) throw maintenanceError(404, 'asset_not_found', 'Fixed asset was not found');
  }
  if (input.teamId) {
    const team = await withSqliteRetry(() =>
      prisma.maintenanceTeam.findFirst({
        where: {
          id: input.teamId ?? undefined,
          organizationId,
          branchId: input.branchId,
          isActive: true,
        },
      }),
    );
    if (!team) throw maintenanceError(404, 'team_not_found', 'Maintenance team was not found');
  }
  if (input.checklistTemplateId) {
    const template = await withSqliteRetry(() =>
      prisma.maintenanceChecklistTemplate.findFirst({
        where: {
          id: input.checklistTemplateId ?? undefined,
          organizationId,
          branchId: input.branchId,
          isActive: true,
        },
      }),
    );
    if (!template)
      throw maintenanceError(404, 'template_not_found', 'Checklist template was not found');
  }
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const planNumber = await nextFacilityNumber(tx, {
        organizationId,
        branchId: input.branchId,
        key: 'preventive_plan',
        prefix: setting.planPrefix,
      });
      const plan = await tx.preventivePlan.create({
        data: {
          organizationId,
          branchId: input.branchId,
          planNumber,
          facilityId: input.facilityId ?? null,
          componentId: input.componentId ?? null,
          fixedAssetId: input.fixedAssetId ?? null,
          categoryId: category.id,
          title: input.title,
          taskDescription: input.taskDescription,
          frequency: input.frequency,
          intervalDays: input.intervalDays ?? null,
          lastCompletedDate: input.lastCompletedDate ? parseDate(input.lastCompletedDate) : null,
          nextDueDate: parseDate(input.nextDueDate),
          teamId: input.teamId ?? null,
          checklistTemplateId: input.checklistTemplateId ?? null,
          estimatedMinutes: input.estimatedMinutes ?? null,
          requiredMaterialsNotes: input.requiredMaterialsNotes ?? null,
          approvalRequired: input.approvalRequired ?? false,
          createdBy: context.user.id,
          updatedBy: context.user.id,
        },
        include: planInclude,
      });
      await recordMaintenanceEvent(tx, {
        context,
        branchId: input.branchId,
        entityType: 'preventive_plan',
        entityId: plan.id,
        action: 'maintenance.preventive_plan.created',
        details: { planNumber, frequency: input.frequency },
      });
      return plan;
    }),
  );
}

export async function updatePreventivePlan(
  context: AuthContext,
  planId: string,
  input: {
    title?: string;
    taskDescription?: string;
    frequency?: string;
    intervalDays?: number | null;
    nextDueDate?: string;
    teamId?: string | null;
    checklistTemplateId?: string | null;
    estimatedMinutes?: number | null;
    requiredMaterialsNotes?: string | null;
    approvalRequired?: boolean;
    isActive?: boolean;
    reason?: string | null;
  },
) {
  assertPermission(context, MAINTENANCE_PERMISSIONS.preventiveManage);
  const plan = await withSqliteRetry(() =>
    prisma.preventivePlan.findFirst({
      where: { id: planId, organizationId: context.user.organizationId },
    }),
  );
  if (!plan) throw maintenanceError(404, 'plan_not_found', 'Preventive plan was not found');
  await requireBranch(context, plan.branchId);
  if (
    input.frequency &&
    !PREVENTIVE_FREQUENCIES.includes(input.frequency as (typeof PREVENTIVE_FREQUENCIES)[number])
  ) {
    throw maintenanceError(400, 'invalid_frequency', 'Preventive frequency is not valid');
  }
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const updated = await tx.preventivePlan.update({
        where: { id: plan.id },
        data: {
          title: input.title,
          taskDescription: input.taskDescription,
          frequency: input.frequency,
          intervalDays: input.intervalDays,
          nextDueDate: input.nextDueDate ? parseDate(input.nextDueDate) : undefined,
          teamId: input.teamId,
          checklistTemplateId: input.checklistTemplateId,
          estimatedMinutes: input.estimatedMinutes,
          requiredMaterialsNotes: input.requiredMaterialsNotes,
          approvalRequired: input.approvalRequired,
          isActive: input.isActive,
          updatedBy: context.user.id,
        },
        include: planInclude,
      });
      await recordMaintenanceEvent(tx, {
        context,
        branchId: plan.branchId,
        entityType: 'preventive_plan',
        entityId: plan.id,
        action: 'maintenance.preventive_plan.updated',
        reason: input.reason ?? null,
        details: { nextDueDate: input.nextDueDate ?? null },
      });
      return updated;
    }),
  );
}

export async function generateDuePreventiveWorkOrders(context: AuthContext, branchId?: string) {
  assertPermission(context, MAINTENANCE_PERMISSIONS.preventiveManage);
  if (branchId) await requireBranch(context, branchId);
  const branchIds = branchId ? [branchId] : await accessibleBranchIds(context);
  const plans = await withSqliteRetry(() =>
    prisma.preventivePlan.findMany({
      where: {
        organizationId: context.user.organizationId,
        branchId: { in: branchIds },
        isActive: true,
      },
      include: { category: true },
    }),
  );
  let generated = 0;
  for (const plan of plans) {
    const setting = await getMaintenanceSetting(context, plan.branchId);
    if (!setting.autoGeneratePreventive) continue;
    const horizon = addDays(dateOnly(new Date()), setting.preventiveHorizonDays);
    if (plan.nextDueDate > horizon) continue;
    const dueKey = dateOnly(plan.nextDueDate);
    const existing = await withSqliteRetry(() =>
      prisma.preventiveOccurrence.findFirst({
        where: {
          organizationId: context.user.organizationId,
          planId: plan.id,
          dueDate: dueKey,
        },
      }),
    );
    if (existing) continue;
    try {
      await withSqliteRetry(() =>
        prisma.$transaction(async (tx) => {
          const workOrderNumber = await nextFacilityNumber(tx, {
            organizationId: plan.organizationId,
            branchId: plan.branchId,
            key: 'work_order',
            prefix: setting.workOrderPrefix,
          });
          const workOrder = await tx.workOrder.create({
            data: {
              organizationId: plan.organizationId,
              branchId: plan.branchId,
              workOrderNumber,
              facilityId: plan.facilityId,
              componentId: plan.componentId,
              fixedAssetId: plan.fixedAssetId,
              categoryId: plan.categoryId,
              priorityId: await getDefaultPriorityId(tx, plan.organizationId),
              title: plan.title,
              description: plan.taskDescription,
              teamId: plan.teamId,
              status: 'APPROVED',
              safetyCritical: plan.category.isSafetyCritical,
              plannedStart: dueKey,
              targetCompletion: addDays(dueKey, setting.defaultCompletionDays),
              instructions: plan.requiredMaterialsNotes,
              currencyCode: setting.currencyCode,
              createdBy: context.user.id,
              updatedBy: context.user.id,
            },
          });
          await tx.preventiveOccurrence.create({
            data: {
              organizationId: plan.organizationId,
              branchId: plan.branchId,
              planId: plan.id,
              dueDate: dueKey,
              workOrderId: workOrder.id,
              status: 'GENERATED',
              createdBy: context.user.id,
            },
          });
          await tx.workOrderHistory.create({
            data: {
              organizationId: plan.organizationId,
              branchId: plan.branchId,
              workOrderId: workOrder.id,
              fromStatus: null,
              toStatus: 'APPROVED',
              action: 'GENERATE_PREVENTIVE',
              reason: `Preventive plan ${plan.planNumber}`,
              actorId: context.user.id,
            },
          });
          const interval = plan.intervalDays ?? FREQUENCY_DAYS[plan.frequency] ?? 30;
          let nextDue = addDays(dueKey, interval);
          if (nextDue <= dueKey) nextDue = addDays(dueKey, 1);
          await tx.preventivePlan.update({
            where: { id: plan.id },
            data: { nextDueDate: nextDue, updatedBy: context.user.id },
          });
          await recordMaintenanceEvent(tx, {
            context,
            branchId: plan.branchId,
            entityType: 'preventive_plan',
            entityId: plan.id,
            action: 'maintenance.preventive_plan.generated',
            details: { workOrderId: workOrder.id, dueDate: dueKey.toISOString() },
          });
        }),
      );
      generated += 1;
    } catch (error) {
      if (!isUniqueError(error)) throw error;
    }
  }
  return { generated };
}

async function getDefaultPriorityId(
  tx: Prisma.TransactionClient,
  organizationId: string,
): Promise<string> {
  const priority =
    (await tx.maintenancePriority.findFirst({
      where: { organizationId, code: 'MEDIUM', isActive: true },
      select: { id: true },
    })) ??
    (await tx.maintenancePriority.findFirst({
      where: { organizationId, isActive: true },
      orderBy: { level: 'asc' },
      select: { id: true },
    }));
  if (!priority)
    throw maintenanceError(409, 'priority_missing', 'Maintenance priorities are not configured');
  return priority.id;
}

function isUniqueError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: string }).code === 'P2002'
  );
}

export async function listChecklistTemplates(context: AuthContext, branchId?: string) {
  assertPermission(context, MAINTENANCE_PERMISSIONS.inspectionView);
  const branchIds = branchId ? [branchId] : await accessibleBranchIds(context);
  if (branchId) await requireBranch(context, branchId);
  return withSqliteRetry(() =>
    prisma.maintenanceChecklistTemplate.findMany({
      where: {
        organizationId: context.user.organizationId,
        branchId: { in: branchIds },
        isActive: true,
      },
      include: { items: { where: { isActive: true }, orderBy: { sequence: 'asc' } } },
      orderBy: { nameEn: 'asc' },
    }),
  );
}

export async function createChecklistTemplate(
  context: AuthContext,
  input: {
    branchId: string;
    code: string;
    nameEn: string;
    nameAr: string;
    checklistType: string;
    description?: string | null;
    items: Array<{
      itemEn: string;
      itemAr: string;
      expectedCondition?: string | null;
      safetyCritical?: boolean;
      photoRequired?: boolean;
    }>;
  },
) {
  assertPermission(context, MAINTENANCE_PERMISSIONS.inspectionPerform);
  await requireBranch(context, input.branchId);
  return withSqliteRetry(() =>
    prisma.maintenanceChecklistTemplate.create({
      data: {
        organizationId: context.user.organizationId,
        branchId: input.branchId,
        code: input.code.toUpperCase(),
        nameEn: input.nameEn,
        nameAr: input.nameAr,
        checklistType: input.checklistType,
        description: input.description ?? null,
        createdBy: context.user.id,
        updatedBy: context.user.id,
        items: {
          create: input.items.map((item, index) => ({
            sequence: index + 1,
            itemEn: item.itemEn,
            itemAr: item.itemAr,
            expectedCondition: item.expectedCondition ?? null,
            safetyCritical: item.safetyCritical ?? false,
            photoRequired: item.photoRequired ?? false,
          })),
        },
      },
      include: { items: true },
    }),
  );
}

export async function listInspections(
  context: AuthContext,
  query: { branchId?: string; workOrderId?: string; from?: string; to?: string } = {},
) {
  assertPermission(context, MAINTENANCE_PERMISSIONS.inspectionView);
  if (query.branchId) await requireBranch(context, query.branchId);
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  return withSqliteRetry(() =>
    prisma.maintenanceInspection.findMany({
      where: {
        organizationId: context.user.organizationId,
        branchId: { in: branchIds },
        ...(query.workOrderId ? { workOrderId: query.workOrderId } : {}),
        ...(dateRangeFilter(query.from, query.to)
          ? { inspectionDate: dateRangeFilter(query.from, query.to) }
          : {}),
      },
      include: inspectionInclude,
      orderBy: { inspectionDate: 'desc' },
      take: 500,
    }),
  );
}

export async function createInspection(
  context: AuthContext,
  input: {
    branchId: string;
    templateId?: string | null;
    facilityId?: string | null;
    componentId?: string | null;
    fixedAssetId?: string | null;
    workOrderId?: string | null;
    inspectorEmployeeId: string;
    inspectionDate?: string | null;
    notes?: string | null;
  },
) {
  assertPermission(context, MAINTENANCE_PERMISSIONS.inspectionPerform);
  await requireBranch(context, input.branchId);
  const organizationId = context.user.organizationId;
  const employee = await withSqliteRetry(() =>
    prisma.hrEmployee.findFirst({
      where: {
        id: input.inspectorEmployeeId ?? undefined,
        organizationId,
        branchId: input.branchId,
        isActive: true,
      },
    }),
  );
  if (!employee) throw maintenanceError(404, 'employee_not_found', 'Inspector was not found');
  const templateId = input.templateId ?? null;
  const template = templateId
    ? await withSqliteRetry(() =>
        prisma.maintenanceChecklistTemplate.findFirst({
          where: {
            id: templateId,
            organizationId,
            branchId: input.branchId,
            isActive: true,
          },
        }),
      )
    : null;
  if (templateId && !template) {
    throw maintenanceError(404, 'template_not_found', 'Checklist template was not found');
  }
  const templateItems = template
    ? await withSqliteRetry(() =>
        prisma.maintenanceChecklistItem.findMany({
          where: { organizationId, templateId: template.id, isActive: true },
          orderBy: { sequence: 'asc' },
        }),
      )
    : [];
  if (input.workOrderId) {
    const order = await withSqliteRetry(() =>
      prisma.workOrder.findFirst({
        where: { id: input.workOrderId ?? undefined, organizationId, branchId: input.branchId },
      }),
    );
    if (!order) throw maintenanceError(404, 'work_order_not_found', 'Work order was not found');
  }
  const setting = await getMaintenanceSetting(context, input.branchId);
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const inspectionNumber = await nextFacilityNumber(tx, {
        organizationId,
        branchId: input.branchId,
        key: 'inspection',
        prefix: setting.inspectionPrefix,
      });
      const inspection = await tx.maintenanceInspection.create({
        data: {
          organizationId,
          branchId: input.branchId,
          inspectionNumber,
          templateId: template?.id ?? null,
          facilityId: input.facilityId ?? null,
          componentId: input.componentId ?? null,
          fixedAssetId: input.fixedAssetId ?? null,
          workOrderId: input.workOrderId ?? null,
          inspectorEmployeeId: employee.id,
          inspectionDate: input.inspectionDate ? parseDate(input.inspectionDate) : new Date(),
          status: 'DRAFT',
          notes: input.notes ?? null,
          createdBy: context.user.id,
          updatedBy: context.user.id,
          items:
            templateItems.length > 0
              ? {
                  create: templateItems.map((item) => ({
                    sequence: item.sequence,
                    itemEn: item.itemEn,
                    itemAr: item.itemAr,
                    expectedCondition: item.expectedCondition,
                    result: 'PASS',
                    safetyCritical: item.safetyCritical,
                  })),
                }
              : undefined,
        },
        include: inspectionInclude,
      });
      await recordMaintenanceEvent(tx, {
        context,
        branchId: input.branchId,
        entityType: 'maintenance_inspection',
        entityId: inspection.id,
        action: 'maintenance.inspection.created',
        details: { inspectionNumber, workOrderId: input.workOrderId ?? null },
      });
      return inspection;
    }),
  );
}

export async function completeInspection(
  context: AuthContext,
  inspectionId: string,
  input: {
    items: Array<{
      sequence: number;
      actualCondition?: string | null;
      result: string;
      notes?: string | null;
      attachmentId?: string | null;
    }>;
    notes?: string | null;
    exceptionReason?: string | null;
  },
) {
  assertPermission(context, MAINTENANCE_PERMISSIONS.inspectionPerform);
  const inspection = await withSqliteRetry(() =>
    prisma.maintenanceInspection.findFirst({
      where: { id: inspectionId, organizationId: context.user.organizationId },
      include: { items: true },
    }),
  );
  if (!inspection) throw maintenanceError(404, 'inspection_not_found', 'Inspection was not found');
  await requireBranch(context, inspection.branchId);
  if (inspection.status !== 'DRAFT') {
    throw maintenanceError(409, 'inspection_complete', 'Inspection is already completed');
  }
  const itemMap = new Map(inspection.items.map((item) => [item.sequence, item]));
  let safetyException = false;
  for (const entry of input.items) {
    const existing = itemMap.get(entry.sequence);
    if (!existing) throw maintenanceError(400, 'invalid_item', 'Inspection item was not found');
    if (existing.safetyCritical && entry.result !== 'PASS') safetyException = true;
  }
  if (safetyException && !input.exceptionReason?.trim()) {
    throw maintenanceError(
      409,
      'safety_exception_required',
      'A documented authorized exception is required for a safety-critical failure',
    );
  }
  const overallResult = input.items.some((entry) => entry.result === 'FAIL') ? 'FAIL' : 'PASS';
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      for (const entry of input.items) {
        await tx.maintenanceInspectionItem.updateMany({
          where: { inspectionId: inspection.id, sequence: entry.sequence },
          data: {
            actualCondition: entry.actualCondition ?? null,
            result: entry.result,
            notes: entry.notes ?? null,
            attachmentId: entry.attachmentId ?? null,
          },
        });
      }
      const updated = await tx.maintenanceInspection.update({
        where: { id: inspection.id },
        data: {
          status: 'COMPLETED',
          overallResult,
          notes: input.notes ?? inspection.notes,
          completedAt: new Date(),
          updatedBy: context.user.id,
        },
        include: inspectionInclude,
      });
      if (inspection.workOrderId) {
        await tx.workOrder.update({
          where: { id: inspection.workOrderId },
          data: { inspectionResult: overallResult, updatedBy: context.user.id },
        });
      }
      await recordMaintenanceEvent(tx, {
        context,
        branchId: inspection.branchId,
        entityType: 'maintenance_inspection',
        entityId: inspection.id,
        action: 'maintenance.inspection.completed',
        details: {
          overallResult,
          exceptionReason: input.exceptionReason ?? null,
          safetyException,
        },
      });
      return updated;
    }),
  );
}
