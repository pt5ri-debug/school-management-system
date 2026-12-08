import 'server-only';
import type { Prisma } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import { MAINTENANCE_PERMISSIONS } from './constants';
import {
  accessibleBranchIds,
  addDays,
  assertPermission,
  dateOnly,
  dateRangeFilter,
  maintenanceError,
  recordMaintenanceEvent,
  requireBranch,
} from './shared';

export type MaintenanceReportType =
  | 'FACILITY_DIRECTORY'
  | 'REQUESTS'
  | 'WORK_ORDERS'
  | 'PREVENTIVE_COMPLIANCE'
  | 'OVERDUE_MAINTENANCE'
  | 'TECHNICIAN_WORKLOAD'
  | 'CONTRACTOR_PERFORMANCE'
  | 'SPARE_PARTS'
  | 'COSTS'
  | 'DOWNTIME'
  | 'WARRANTY_EXPIRY'
  | 'ASSET_HISTORY';

export type MaintenanceReport = {
  report: string;
  title: string;
  columns: Array<{ key: string; label: string }>;
  rows: Array<Record<string, string | number | null>>;
  total: number;
};

const REPORT_TITLES: Record<MaintenanceReportType, string> = {
  FACILITY_DIRECTORY: 'Facility directory',
  REQUESTS: 'Maintenance requests',
  WORK_ORDERS: 'Work orders',
  PREVENTIVE_COMPLIANCE: 'Preventive maintenance compliance',
  OVERDUE_MAINTENANCE: 'Overdue maintenance',
  TECHNICIAN_WORKLOAD: 'Technician workload',
  CONTRACTOR_PERFORMANCE: 'Contractor performance',
  SPARE_PARTS: 'Spare parts consumption',
  COSTS: 'Maintenance costs',
  DOWNTIME: 'Facility downtime',
  WARRANTY_EXPIRY: 'Warranty and contract expiry',
  ASSET_HISTORY: 'Asset maintenance history',
};

export async function getMaintenanceDashboard(context: AuthContext, branchId?: string) {
  assertPermission(context, MAINTENANCE_PERMISSIONS.dashboardView);
  if (branchId) await requireBranch(context, branchId);
  const branchIds = branchId ? [branchId] : await accessibleBranchIds(context);
  const organizationId = context.user.organizationId;
  const now = new Date();
  const today = dateOnly(now);
  const horizon = addDays(today, 7);
  const base = { organizationId, branchId: { in: branchIds } };
  const [
    openRequests,
    emergencyRequests,
    highRequests,
    inProgressWorkOrders,
    overdueWorkOrders,
    preventiveDue,
    overduePreventive,
    underMaintenance,
    unavailable,
    pendingVerification,
    activeRestrictions,
    contractorPending,
    costEstimate,
    costActual,
    recentRequests,
    recentWorkOrders,
  ] = await Promise.all([
    withSqliteRetry(() =>
      prisma.maintenanceRequest.count({
        where: {
          ...base,
          status: { notIn: ['CLOSED', 'CANCELLED', 'REJECTED', 'VERIFIED'] },
        },
      }),
    ),
    withSqliteRetry(() =>
      prisma.maintenanceRequest.count({
        where: {
          ...base,
          status: { notIn: ['CLOSED', 'CANCELLED', 'REJECTED'] },
          priority: { code: 'EMERGENCY' },
        },
      }),
    ),
    withSqliteRetry(() =>
      prisma.maintenanceRequest.count({
        where: {
          ...base,
          status: { notIn: ['CLOSED', 'CANCELLED', 'REJECTED'] },
          priority: { code: 'HIGH' },
        },
      }),
    ),
    withSqliteRetry(() => prisma.workOrder.count({ where: { ...base, status: 'IN_PROGRESS' } })),
    withSqliteRetry(() =>
      prisma.workOrder.count({
        where: {
          ...base,
          status: { notIn: ['CLOSED', 'CANCELLED', 'VERIFIED'] },
          targetCompletion: { lt: now },
        },
      }),
    ),
    withSqliteRetry(() =>
      prisma.preventivePlan.count({
        where: { ...base, isActive: true, nextDueDate: { lte: horizon } },
      }),
    ),
    withSqliteRetry(() =>
      prisma.preventivePlan.count({
        where: { ...base, isActive: true, nextDueDate: { lt: today } },
      }),
    ),
    withSqliteRetry(() =>
      prisma.facility.count({ where: { ...base, status: 'UNDER_MAINTENANCE' } }),
    ),
    withSqliteRetry(() =>
      prisma.facility.count({
        where: {
          ...base,
          status: { in: ['TEMPORARILY_UNAVAILABLE', 'RESTRICTED', 'PERMANENTLY_CLOSED'] },
        },
      }),
    ),
    withSqliteRetry(() =>
      prisma.workOrder.count({
        where: { ...base, status: { in: ['COMPLETED', 'AWAITING_VERIFICATION'] } },
      }),
    ),
    withSqliteRetry(() =>
      prisma.facilityRestriction.count({ where: { ...base, status: 'ACTIVE' } }),
    ),
    withSqliteRetry(() =>
      prisma.contractorService.count({ where: { ...base, reviewStatus: 'PENDING' } }),
    ),
    withSqliteRetry(() =>
      prisma.maintenanceCost.aggregate({
        where: { ...base, status: { in: ['ESTIMATED', 'APPROVED'] } },
        _sum: { amountMinor: true },
      }),
    ),
    withSqliteRetry(() =>
      prisma.maintenanceCost.aggregate({
        where: { ...base, status: { in: ['INCURRED', 'INVOICED', 'PAID'] } },
        _sum: { amountMinor: true },
      }),
    ),
    withSqliteRetry(() =>
      prisma.maintenanceRequest.findMany({
        where: base,
        include: {
          facility: { select: { code: true, nameEn: true, nameAr: true } },
          priority: { select: { code: true, nameEn: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
    ),
    withSqliteRetry(() =>
      prisma.workOrder.findMany({
        where: base,
        include: {
          facility: { select: { code: true, nameEn: true, nameAr: true } },
          assignedEmployee: { select: { nameEn: true, nameAr: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
    ),
  ]);
  return {
    counters: {
      openRequests,
      emergencyRequests,
      highRequests,
      inProgressWorkOrders,
      overdueWorkOrders,
      preventiveDue,
      overduePreventive,
      underMaintenance,
      unavailable,
      pendingVerification,
      activeRestrictions,
      contractorPending,
      estimatedCostMinor: costEstimate._sum.amountMinor ?? 0,
      actualCostMinor: costActual._sum.amountMinor ?? 0,
    },
    recentRequests,
    recentWorkOrders,
  };
}

export async function generateMaintenanceReport(
  context: AuthContext,
  input: {
    report: MaintenanceReportType;
    branchId?: string;
    facilityId?: string;
    assetId?: string;
    assignedEmployeeId?: string;
    from?: string;
    to?: string;
    format?: 'json' | 'csv';
  },
): Promise<MaintenanceReport> {
  assertPermission(context, MAINTENANCE_PERMISSIONS.reportView);
  if (input.branchId) await requireBranch(context, input.branchId);
  const branchIds = input.branchId ? [input.branchId] : await accessibleBranchIds(context);
  const organizationId = context.user.organizationId;
  const base: Prisma.WorkOrderWhereInput = {
    organizationId,
    branchId: { in: branchIds },
    ...(input.facilityId ? { facilityId: input.facilityId } : {}),
    ...(input.assetId ? { fixedAssetId: input.assetId } : {}),
    ...(input.assignedEmployeeId ? { assignedEmployeeId: input.assignedEmployeeId } : {}),
    ...(dateRangeFilter(input.from, input.to)
      ? { createdAt: dateRangeFilter(input.from, input.to) }
      : {}),
  };

  if (input.report === 'COSTS' || input.report === 'SPARE_PARTS') {
    assertPermission(context, MAINTENANCE_PERMISSIONS.costView);
  }

  let columns: MaintenanceReport['columns'] = [];
  let rows: MaintenanceReport['rows'] = [];

  if (input.report === 'FACILITY_DIRECTORY') {
    const facilities = await withSqliteRetry(() =>
      prisma.facility.findMany({
        where: {
          organizationId,
          branchId: { in: branchIds },
          ...(input.facilityId ? { id: input.facilityId } : {}),
        },
        include: { facilityType: true, department: true, responsibleEmployee: true },
        orderBy: [{ building: 'asc' }, { code: 'asc' }],
        take: 2000,
      }),
    );
    columns = [
      { key: 'code', label: 'Code' },
      { key: 'nameEn', label: 'Name (English)' },
      { key: 'type', label: 'Type' },
      { key: 'building', label: 'Building' },
      { key: 'floor', label: 'Floor' },
      { key: 'status', label: 'Status' },
      { key: 'department', label: 'Department' },
      { key: 'responsible', label: 'Responsible employee' },
    ];
    rows = facilities.map((facility) => ({
      code: facility.code,
      nameEn: facility.nameEn,
      type: facility.facilityType.nameEn,
      building: facility.building,
      floor: facility.floor,
      status: facility.status,
      department: facility.department?.nameEn ?? null,
      responsible: facility.responsibleEmployee?.nameEn ?? null,
    }));
  } else if (input.report === 'REQUESTS') {
    const requests = await withSqliteRetry(() =>
      prisma.maintenanceRequest.findMany({
        where: {
          organizationId,
          branchId: { in: branchIds },
          ...(input.facilityId ? { facilityId: input.facilityId } : {}),
          ...(dateRangeFilter(input.from, input.to)
            ? { requestDate: dateRangeFilter(input.from, input.to) }
            : {}),
        },
        include: { facility: true, category: true, priority: true, requestedBy: true },
        orderBy: { requestDate: 'desc' },
        take: 2000,
      }),
    );
    columns = [
      { key: 'number', label: 'Request number' },
      { key: 'date', label: 'Date' },
      { key: 'facility', label: 'Facility' },
      { key: 'category', label: 'Category' },
      { key: 'priority', label: 'Priority' },
      { key: 'status', label: 'Status' },
      { key: 'requestedBy', label: 'Requested by' },
      { key: 'safetyRisk', label: 'Safety risk' },
    ];
    rows = requests.map((request) => ({
      number: request.requestNumber,
      date: request.requestDate.toISOString().slice(0, 10),
      facility: request.facility.code,
      category: request.category.nameEn,
      priority: request.priority.nameEn,
      status: request.status,
      requestedBy: request.requestedBy.nameEn,
      safetyRisk: request.safetyRisk ? 'YES' : 'NO',
    }));
  } else if (
    input.report === 'WORK_ORDERS' ||
    input.report === 'OVERDUE_MAINTENANCE' ||
    input.report === 'TECHNICIAN_WORKLOAD'
  ) {
    const where: Prisma.WorkOrderWhereInput =
      input.report === 'OVERDUE_MAINTENANCE'
        ? {
            ...base,
            status: { notIn: ['CLOSED', 'CANCELLED', 'VERIFIED'] },
            targetCompletion: { lt: new Date() },
          }
        : base;
    const workOrders = await withSqliteRetry(() =>
      prisma.workOrder.findMany({
        where,
        include: {
          facility: true,
          category: true,
          priority: true,
          assignedEmployee: true,
          team: true,
        },
        orderBy: { createdAt: 'desc' },
        take: 2000,
      }),
    );
    columns = [
      { key: 'number', label: 'Work order' },
      { key: 'facility', label: 'Facility' },
      { key: 'title', label: 'Title' },
      { key: 'category', label: 'Category' },
      { key: 'priority', label: 'Priority' },
      { key: 'status', label: 'Status' },
      { key: 'assignee', label: 'Assignee' },
      { key: 'team', label: 'Team' },
      { key: 'target', label: 'Target completion' },
      { key: 'estimated', label: 'Estimated minor' },
      { key: 'actual', label: 'Actual minor' },
    ];
    rows = workOrders.map((order) => ({
      number: order.workOrderNumber,
      facility: order.facility?.code ?? null,
      title: order.title,
      category: order.category.nameEn,
      priority: order.priority.nameEn,
      status: order.status,
      assignee: order.assignedEmployee?.nameEn ?? null,
      team: order.team?.nameEn ?? null,
      target: order.targetCompletion?.toISOString().slice(0, 10) ?? null,
      estimated: order.estimatedCostMinor,
      actual: order.actualCostMinor,
    }));
    if (input.report === 'TECHNICIAN_WORKLOAD') {
      const grouped = new Map<string, { assignee: string; open: number; completed: number }>();
      for (const order of workOrders) {
        const key = order.assignedEmployeeId ?? 'unassigned';
        const current = grouped.get(key) ?? {
          assignee: order.assignedEmployee?.nameEn ?? 'Unassigned',
          open: 0,
          completed: 0,
        };
        if (['CLOSED', 'VERIFIED', 'CANCELLED'].includes(order.status)) current.completed += 1;
        else current.open += 1;
        grouped.set(key, current);
      }
      columns = [
        { key: 'assignee', label: 'Technician' },
        { key: 'open', label: 'Open work orders' },
        { key: 'completed', label: 'Completed work orders' },
      ];
      rows = [...grouped.values()];
    }
  } else if (input.report === 'PREVENTIVE_COMPLIANCE') {
    const plans = await withSqliteRetry(() =>
      prisma.preventivePlan.findMany({
        where: { organizationId, branchId: { in: branchIds } },
        include: { facility: true, fixedAsset: true, category: true, team: true },
        orderBy: { nextDueDate: 'asc' },
        take: 2000,
      }),
    );
    columns = [
      { key: 'plan', label: 'Plan number' },
      { key: 'title', label: 'Title' },
      { key: 'target', label: 'Facility or asset' },
      { key: 'category', label: 'Category' },
      { key: 'frequency', label: 'Frequency' },
      { key: 'nextDue', label: 'Next due' },
      { key: 'lastCompleted', label: 'Last completed' },
      { key: 'status', label: 'Status' },
    ];
    rows = plans.map((plan) => ({
      plan: plan.planNumber,
      title: plan.title,
      target: plan.facility?.code ?? plan.fixedAsset?.assetNumber ?? null,
      category: plan.category.nameEn,
      frequency: plan.frequency,
      nextDue: plan.nextDueDate.toISOString().slice(0, 10),
      lastCompleted: plan.lastCompletedDate?.toISOString().slice(0, 10) ?? null,
      status: !plan.isActive
        ? 'INACTIVE'
        : plan.nextDueDate < dateOnly(new Date())
          ? 'OVERDUE'
          : 'CURRENT',
    }));
  } else if (input.report === 'CONTRACTOR_PERFORMANCE') {
    const services = await withSqliteRetry(() =>
      prisma.contractorService.findMany({
        where: {
          organizationId,
          branchId: { in: branchIds },
          ...(dateRangeFilter(input.from, input.to)
            ? { serviceDate: dateRangeFilter(input.from, input.to) }
            : {}),
        },
        include: { supplier: true, workOrder: true },
        orderBy: { serviceDate: 'desc' },
        take: 2000,
      }),
    );
    columns = [
      { key: 'supplier', label: 'Supplier' },
      { key: 'workOrder', label: 'Work order' },
      { key: 'serviceType', label: 'Service type' },
      { key: 'date', label: 'Service date' },
      { key: 'quotation', label: 'Quotation minor' },
      { key: 'actual', label: 'Actual cost minor' },
      { key: 'review', label: 'Review status' },
      { key: 'warranty', label: 'Warranty until' },
    ];
    rows = services.map((service) => ({
      supplier: service.supplier.nameEn,
      workOrder: service.workOrder.workOrderNumber,
      serviceType: service.serviceType,
      date: service.serviceDate.toISOString().slice(0, 10),
      quotation: service.quotationMinor,
      actual: service.actualCostMinor,
      review: service.reviewStatus,
      warranty: service.warrantyUntil?.toISOString().slice(0, 10) ?? null,
    }));
  } else if (input.report === 'SPARE_PARTS') {
    const materials = await withSqliteRetry(() =>
      prisma.workOrderMaterial.findMany({
        where: { organizationId, branchId: { in: branchIds } },
        include: { item: true, workOrder: true, stockIssue: true },
        orderBy: { createdAt: 'desc' },
        take: 2000,
      }),
    );
    columns = [
      { key: 'workOrder', label: 'Work order' },
      { key: 'item', label: 'Item' },
      { key: 'requested', label: 'Requested' },
      { key: 'issued', label: 'Issued' },
      { key: 'returned', label: 'Returned' },
      { key: 'unitCost', label: 'Unit cost minor' },
      { key: 'issue', label: 'Stock issue' },
      { key: 'status', label: 'Status' },
    ];
    rows = materials.map((material) => ({
      workOrder: material.workOrder.workOrderNumber,
      item: `${material.item.code} - ${material.item.nameEn}`,
      requested: material.requestedQuantity,
      issued: material.issuedQuantity,
      returned: material.returnedQuantity,
      unitCost: material.unitCostMinor,
      issue: material.stockIssue?.issueNumber ?? null,
      status: material.status,
    }));
  } else if (input.report === 'COSTS') {
    const costs = await withSqliteRetry(() =>
      prisma.maintenanceCost.findMany({
        where: {
          organizationId,
          branchId: { in: branchIds },
          ...(dateRangeFilter(input.from, input.to)
            ? { incurredDate: dateRangeFilter(input.from, input.to) }
            : {}),
        },
        include: { workOrder: true, supplier: true },
        orderBy: { createdAt: 'desc' },
        take: 2000,
      }),
    );
    columns = [
      { key: 'workOrder', label: 'Work order' },
      { key: 'costType', label: 'Cost type' },
      { key: 'status', label: 'Status' },
      { key: 'amount', label: 'Amount minor' },
      { key: 'currency', label: 'Currency' },
      { key: 'supplier', label: 'Supplier' },
      { key: 'reference', label: 'Reference' },
      { key: 'incurred', label: 'Incurred date' },
    ];
    rows = costs.map((cost) => ({
      workOrder: cost.workOrder.workOrderNumber,
      costType: cost.costType,
      status: cost.status,
      amount: cost.amountMinor,
      currency: cost.currencyCode,
      supplier: cost.supplier?.nameEn ?? null,
      reference: cost.reference,
      incurred: cost.incurredDate?.toISOString().slice(0, 10) ?? null,
    }));
  } else if (input.report === 'DOWNTIME') {
    const downtime = await withSqliteRetry(() =>
      prisma.facilityDowntime.findMany({
        where: {
          organizationId,
          branchId: { in: branchIds },
          ...(dateRangeFilter(input.from, input.to)
            ? { startAt: dateRangeFilter(input.from, input.to) }
            : {}),
        },
        include: { facility: true, workOrder: true },
        orderBy: { startAt: 'desc' },
        take: 2000,
      }),
    );
    columns = [
      { key: 'facility', label: 'Facility' },
      { key: 'start', label: 'Start' },
      { key: 'end', label: 'End' },
      { key: 'reason', label: 'Reason' },
      { key: 'impact', label: 'Operational impact' },
      { key: 'workOrder', label: 'Work order' },
    ];
    rows = downtime.map((row) => ({
      facility: row.facility.code,
      start: row.startAt.toISOString(),
      end: row.endAt?.toISOString() ?? null,
      reason: row.reason,
      impact: row.operationalImpact,
      workOrder: row.workOrder?.workOrderNumber ?? null,
    }));
  } else if (input.report === 'WARRANTY_EXPIRY') {
    const contracts = await withSqliteRetry(() =>
      prisma.maintenanceContract.findMany({
        where: { organizationId, branchId: { in: branchIds } },
        include: { supplier: true },
        orderBy: { endDate: 'asc' },
        take: 2000,
      }),
    );
    columns = [
      { key: 'contract', label: 'Contract' },
      { key: 'title', label: 'Title' },
      { key: 'supplier', label: 'Supplier' },
      { key: 'start', label: 'Start date' },
      { key: 'end', label: 'End date' },
      { key: 'status', label: 'Renewal status' },
    ];
    rows = contracts.map((contract) => ({
      contract: contract.contractNumber,
      title: contract.title,
      supplier: contract.supplier.nameEn,
      start: contract.startDate.toISOString().slice(0, 10),
      end: contract.endDate.toISOString().slice(0, 10),
      status: contract.renewalStatus,
    }));
  } else if (input.report === 'ASSET_HISTORY') {
    if (!input.assetId) {
      throw maintenanceError(
        400,
        'asset_required',
        'assetId is required for asset maintenance history',
      );
    }
    const asset = await withSqliteRetry(() =>
      prisma.fixedAsset.findFirst({
        where: {
          id: input.assetId,
          organizationId,
          branchId: { in: branchIds },
        },
      }),
    );
    if (!asset) throw maintenanceError(404, 'asset_not_found', 'Fixed asset was not found');
    const orders = await withSqliteRetry(() =>
      prisma.workOrder.findMany({
        where: { organizationId, fixedAssetId: asset.id },
        include: { facility: true, category: true, priority: true, assignedEmployee: true },
        orderBy: { createdAt: 'desc' },
        take: 2000,
      }),
    );
    columns = [
      { key: 'number', label: 'Work order' },
      { key: 'facility', label: 'Facility' },
      { key: 'title', label: 'Title' },
      { key: 'category', label: 'Category' },
      { key: 'status', label: 'Status' },
      { key: 'assignee', label: 'Technician' },
      { key: 'completed', label: 'Completed date' },
      { key: 'actual', label: 'Actual cost minor' },
    ];
    rows = orders.map((order) => ({
      number: order.workOrderNumber,
      facility: order.facility?.code ?? null,
      title: order.title,
      category: order.category.nameEn,
      status: order.status,
      assignee: order.assignedEmployee?.nameEn ?? null,
      completed: order.actualCompletion?.toISOString().slice(0, 10) ?? null,
      actual: order.actualCostMinor,
    }));
  } else {
    throw maintenanceError(400, 'invalid_report', 'Maintenance report is not valid');
  }

  return {
    report: input.report,
    title: REPORT_TITLES[input.report],
    columns,
    rows,
    total: rows.length,
  };
}

export function reportToCsv(report: MaintenanceReport): string {
  const escape = (value: string | number | null): string => {
    if (value === null) return '';
    const text = String(value);
    return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  return [
    report.columns.map((column) => escape(column.label)).join(','),
    ...report.rows.map((row) =>
      report.columns.map((column) => escape(row[column.key] ?? null)).join(','),
    ),
  ].join('\r\n');
}

export async function recordMaintenanceReportExport(
  context: AuthContext,
  branchId: string | null,
  report: string,
): Promise<void> {
  await recordMaintenanceEvent(prisma, {
    context,
    branchId,
    entityType: 'maintenance_report',
    entityId: report,
    action: 'maintenance.report.exported',
    details: { report },
  });
}
