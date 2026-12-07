export const PROCUREMENT_PERMISSIONS = {
  dashboardView: 'procurement.dashboard.view',
  settingsManage: 'procurement.settings.manage',
  supplierView: 'procurement.supplier.view',
  supplierManage: 'procurement.supplier.manage',
  requisitionView: 'procurement.requisition.view',
  requisitionCreate: 'procurement.requisition.create',
  requisitionApprove: 'procurement.requisition.approve',
  quotationView: 'procurement.quotation.view',
  quotationManage: 'procurement.quotation.manage',
  quotationSelect: 'procurement.quotation.select',
  purchaseOrderView: 'procurement.purchase_order.view',
  purchaseOrderCreate: 'procurement.purchase_order.create',
  purchaseOrderApprove: 'procurement.purchase_order.approve',
  receiptView: 'procurement.receipt.view',
  receiptPost: 'procurement.receipt.post',
  receiptException: 'procurement.receipt.exception',
  itemView: 'inventory.item.view',
  itemManage: 'inventory.item.manage',
  warehouseView: 'inventory.warehouse.view',
  warehouseManage: 'inventory.warehouse.manage',
  stockView: 'inventory.stock.view',
  issueView: 'inventory.issue.view',
  issueCreate: 'inventory.issue.create',
  issueApprove: 'inventory.issue.approve',
  transferView: 'inventory.transfer.view',
  transferManage: 'inventory.transfer.manage',
  adjustmentView: 'inventory.adjustment.view',
  adjustmentManage: 'inventory.adjustment.manage',
  stocktakeView: 'inventory.stocktake.view',
  stocktakeManage: 'inventory.stocktake.manage',
  stocktakeApprove: 'inventory.stocktake.approve',
  valuationView: 'inventory.valuation.view',
  reportView: 'inventory.report.view',
  reportExport: 'inventory.report.export',
  assetsView: 'assets.view',
  assetsManage: 'assets.manage',
  assetsAssign: 'assets.assign',
  assetsMaintain: 'assets.maintain',
  assetsAudit: 'assets.audit',
  assetsDispose: 'assets.dispose',
  assetReportView: 'assets.report.view',
  assetReportExport: 'assets.report.export',
} as const;

export type ProcurementPermission =
  (typeof PROCUREMENT_PERMISSIONS)[keyof typeof PROCUREMENT_PERMISSIONS];

export const PROCUREMENT_ADMIN_PERMISSIONS = Object.values(PROCUREMENT_PERMISSIONS);

export const PROCUREMENT_AUDIT_ACTIONS = {
  settingsConfigured: 'procurement.settings.configured',
  supplierCreated: 'procurement.supplier.created',
  supplierUpdated: 'procurement.supplier.updated',
  categoryCreated: 'inventory.category.created',
  categoryUpdated: 'inventory.category.updated',
  unitCreated: 'inventory.unit.created',
  unitUpdated: 'inventory.unit.updated',
  itemCreated: 'inventory.item.created',
  itemUpdated: 'inventory.item.updated',
  warehouseCreated: 'inventory.warehouse.created',
  warehouseUpdated: 'inventory.warehouse.updated',
  locationCreated: 'inventory.location.created',
  requisitionCreated: 'procurement.requisition.created',
  requisitionSubmitted: 'procurement.requisition.submitted',
  requisitionApproved: 'procurement.requisition.approved',
  requisitionRejected: 'procurement.requisition.rejected',
  requisitionReturned: 'procurement.requisition.returned',
  quotationCreated: 'procurement.quotation.created',
  quotationSelected: 'procurement.quotation.selected',
  purchaseOrderCreated: 'procurement.purchase_order.created',
  purchaseOrderSubmitted: 'procurement.purchase_order.submitted',
  purchaseOrderApproved: 'procurement.purchase_order.approved',
  purchaseOrderSent: 'procurement.purchase_order.sent',
  purchaseOrderClosed: 'procurement.purchase_order.closed',
  purchaseOrderCancelled: 'procurement.purchase_order.cancelled',
  receiptCreated: 'procurement.receipt.created',
  receiptPosted: 'procurement.receipt.posted',
  stockMovementPosted: 'inventory.movement.posted',
  stockMovementReversed: 'inventory.movement.reversed',
  issueCreated: 'inventory.issue.created',
  issueApproved: 'inventory.issue.approved',
  issuePosted: 'inventory.issue.posted',
  issueAcknowledged: 'inventory.issue.acknowledged',
  issueRejected: 'inventory.issue.rejected',
  transferCreated: 'inventory.transfer.created',
  transferApproved: 'inventory.transfer.approved',
  transferDispatched: 'inventory.transfer.dispatched',
  transferReceived: 'inventory.transfer.received',
  transferClosed: 'inventory.transfer.closed',
  adjustmentCreated: 'inventory.adjustment.created',
  adjustmentApproved: 'inventory.adjustment.approved',
  adjustmentPosted: 'inventory.adjustment.posted',
  stockCountCreated: 'inventory.stocktake.created',
  stockCountCounted: 'inventory.stocktake.counted',
  stockCountApproved: 'inventory.stocktake.approved',
  stockCountPosted: 'inventory.stocktake.posted',
  assetCategoryCreated: 'assets.category.created',
  assetCreated: 'assets.created',
  assetUpdated: 'assets.updated',
  assetAssigned: 'assets.assigned',
  assetMaintenanceRecorded: 'assets.maintenance.recorded',
  assetAuditCreated: 'assets.audit.created',
  assetAuditApproved: 'assets.audit.approved',
  assetDisposalCreated: 'assets.disposal.created',
  assetDisposalApproved: 'assets.disposal.approved',
  reportExported: 'inventory.report.exported',
  documentLinked: 'procurement.document.linked',
} as const;

export const REQUISITION_STATUSES = [
  'DRAFT',
  'SUBMITTED',
  'UNDER_REVIEW',
  'RETURNED',
  'APPROVED',
  'REJECTED',
  'CONVERTED',
  'CANCELLED',
] as const;
export type RequisitionStatus = (typeof REQUISITION_STATUSES)[number];

export const REQUISITION_TRANSITIONS: Record<RequisitionStatus, readonly RequisitionStatus[]> = {
  DRAFT: ['SUBMITTED', 'CANCELLED'],
  SUBMITTED: ['UNDER_REVIEW', 'APPROVED', 'RETURNED', 'REJECTED', 'CANCELLED'],
  UNDER_REVIEW: ['APPROVED', 'RETURNED', 'REJECTED', 'CANCELLED'],
  RETURNED: ['SUBMITTED', 'CANCELLED'],
  APPROVED: ['CONVERTED', 'CANCELLED'],
  REJECTED: [],
  CONVERTED: [],
  CANCELLED: [],
};

export const PURCHASE_ORDER_STATUSES = [
  'DRAFT',
  'PENDING_APPROVAL',
  'APPROVED',
  'SENT',
  'PARTIALLY_RECEIVED',
  'FULLY_RECEIVED',
  'CLOSED',
  'CANCELLED',
] as const;
export type PurchaseOrderStatus = (typeof PURCHASE_ORDER_STATUSES)[number];

export const PURCHASE_ORDER_TRANSITIONS: Record<
  PurchaseOrderStatus,
  readonly PurchaseOrderStatus[]
> = {
  DRAFT: ['PENDING_APPROVAL', 'CANCELLED'],
  PENDING_APPROVAL: ['APPROVED', 'DRAFT', 'CANCELLED'],
  APPROVED: ['SENT', 'PARTIALLY_RECEIVED', 'FULLY_RECEIVED', 'CANCELLED'],
  SENT: ['PARTIALLY_RECEIVED', 'FULLY_RECEIVED', 'CLOSED', 'CANCELLED'],
  PARTIALLY_RECEIVED: ['PARTIALLY_RECEIVED', 'FULLY_RECEIVED', 'CLOSED'],
  FULLY_RECEIVED: ['CLOSED'],
  CLOSED: [],
  CANCELLED: [],
};

export const STOCK_ISSUE_STATUSES = [
  'DRAFT',
  'SUBMITTED',
  'APPROVED',
  'PARTIALLY_ISSUED',
  'FULLY_ISSUED',
  'REJECTED',
  'CANCELLED',
] as const;
export type StockIssueStatus = (typeof STOCK_ISSUE_STATUSES)[number];

export const STOCK_TRANSFER_STATUSES = [
  'DRAFT',
  'PENDING_APPROVAL',
  'APPROVED',
  'DISPATCHED',
  'RECEIVED',
  'COMPLETED',
  'REJECTED',
  'CANCELLED',
] as const;
export type StockTransferStatus = (typeof STOCK_TRANSFER_STATUSES)[number];

export const STOCK_ADJUSTMENT_TYPES = [
  'INCREASE',
  'DECREASE',
  'WRITE_OFF',
  'DISPOSAL',
  'RETURN',
  'SUPPLIER_RETURN',
] as const;
export type StockAdjustmentType = (typeof STOCK_ADJUSTMENT_TYPES)[number];

export const STOCK_MOVEMENT_TYPES = [
  'OPENING_BALANCE',
  'GOODS_RECEIPT',
  'ISSUE',
  'TRANSFER_OUT',
  'TRANSFER_IN',
  'RETURN',
  'ADJUSTMENT',
  'WRITE_OFF',
  'DISPOSAL',
  'REVERSAL',
] as const;
export type StockMovementType = (typeof STOCK_MOVEMENT_TYPES)[number];

export const STOCK_COUNT_STATUSES = [
  'DRAFT',
  'IN_PROGRESS',
  'PENDING_REVIEW',
  'APPROVED',
  'POSTED',
  'CANCELLED',
] as const;

export const ASSET_CONDITIONS = ['NEW', 'GOOD', 'FAIR', 'POOR', 'DAMAGED'] as const;
export const ASSET_OPERATIONAL_STATUSES = [
  'IN_USE',
  'IDLE',
  'UNDER_MAINTENANCE',
  'LOST',
  'DISPOSED',
  'RETIRED',
] as const;
export const ASSET_ASSIGNMENT_TYPES = [
  'ASSIGN',
  'TRANSFER',
  'RETURN',
  'TEMPORARY',
  'LOSS',
  'DAMAGE',
] as const;
export const ASSET_MAINTENANCE_TYPES = [
  'PREVENTIVE',
  'CORRECTIVE',
  'INSPECTION',
  'REPAIR',
  'WARRANTY_CLAIM',
  'EXTERNAL_SERVICE',
] as const;

export const INVENTORY_REPORT_TYPES = [
  'STOCK_BALANCE',
  'LOW_STOCK',
  'STOCK_MOVEMENTS',
  'STOCK_VALUATION',
  'PROCUREMENT_SUMMARY',
  'SUPPLIER_PERFORMANCE',
  'REQUISITION_STATUS',
  'PURCHASE_ORDER_STATUS',
  'STOCK_ISSUES',
  'STOCK_TRANSFERS',
  'STOCK_ADJUSTMENTS',
  'ASSET_REGISTER',
  'ASSET_MAINTENANCE_DUE',
  'ASSET_DISPOSALS',
] as const;
export type InventoryReportType = (typeof INVENTORY_REPORT_TYPES)[number];
