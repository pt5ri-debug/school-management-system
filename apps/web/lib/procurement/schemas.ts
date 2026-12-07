import { z } from 'zod';
import { iso4217CurrencyCodeSchema, uuidSchema } from '@sms/validation';
import {
  ASSET_ASSIGNMENT_TYPES,
  ASSET_CONDITIONS,
  ASSET_MAINTENANCE_TYPES,
  ASSET_OPERATIONAL_STATUSES,
  INVENTORY_REPORT_TYPES,
  STOCK_ADJUSTMENT_TYPES,
} from './constants';

const optionalText = z.string().trim().max(2000).nullable().optional();
const codeSchema = z
  .string()
  .trim()
  .min(2)
  .max(40)
  .regex(/^[A-Z0-9_-]+$/, 'Code must use uppercase letters, numbers, dashes, or underscores');
const prefixSchema = z
  .string()
  .trim()
  .min(1)
  .max(12)
  .regex(/^[A-Z0-9-]+$/, 'Prefix must use uppercase letters, numbers, or dashes');
const decimalSchema = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .regex(/^\d+(?:\.\d+)?$/, 'Amount must be a positive plain decimal string');
const dateSchema = z.coerce.date();
const quantitySchema = z.number().int().min(1).max(1_000_000);

export const procurementSettingsUpdateSchema = z
  .object({
    branchId: uuidSchema,
    currencyCode: iso4217CurrencyCodeSchema,
    requisitionPrefix: prefixSchema.optional(),
    quotationPrefix: prefixSchema.optional(),
    purchaseOrderPrefix: prefixSchema.optional(),
    receiptPrefix: prefixSchema.optional(),
    issuePrefix: prefixSchema.optional(),
    transferPrefix: prefixSchema.optional(),
    adjustmentPrefix: prefixSchema.optional(),
    stockCountPrefix: prefixSchema.optional(),
    assetPrefix: prefixSchema.optional(),
    requireSeparateApprover: z.boolean().optional(),
    allowPartialReceipts: z.boolean().optional(),
    allowExcessReceipts: z.boolean().optional(),
    allowNegativeStock: z.boolean().optional(),
    maxRequisitionValueMinor: z.number().int().min(0).max(9_000_000_000_000).nullable().optional(),
    maxPurchaseOrderValueMinor: z
      .number()
      .int()
      .min(0)
      .max(9_000_000_000_000)
      .nullable()
      .optional(),
    notes: optionalText,
  })
  .strict();

export const supplierSchema = z
  .object({
    branchId: uuidSchema,
    code: codeSchema,
    nameEn: z.string().trim().min(2).max(200),
    nameAr: z.string().trim().min(2).max(200),
    contactPerson: optionalText,
    phone: z.string().trim().max(40).nullable().optional(),
    email: z.string().trim().email().max(200).nullable().optional(),
    address: optionalText,
    taxNumber: z.string().trim().max(80).nullable().optional(),
    registrationNumber: z.string().trim().max(80).nullable().optional(),
    category: z.string().trim().max(80).nullable().optional(),
    paymentTerms: z.string().trim().max(200).nullable().optional(),
    notes: optionalText,
    isActive: z.boolean().optional(),
  })
  .strict();

export const supplierUpdateSchema = supplierSchema.partial().extend({ id: uuidSchema }).strict();

export const inventoryCategorySchema = z
  .object({
    code: codeSchema,
    nameEn: z.string().trim().min(2).max(120),
    nameAr: z.string().trim().min(2).max(120),
    parentId: uuidSchema.nullable().optional(),
    itemType: z.string().trim().max(80).nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export const inventoryCategoryUpdateSchema = inventoryCategorySchema
  .partial()
  .extend({ id: uuidSchema })
  .strict();

export const inventoryUnitSchema = z
  .object({
    code: codeSchema,
    nameEn: z.string().trim().min(1).max(80),
    nameAr: z.string().trim().min(1).max(80),
    isActive: z.boolean().optional(),
  })
  .strict();

export const inventoryUnitUpdateSchema = inventoryUnitSchema
  .partial()
  .extend({ id: uuidSchema })
  .strict();

export const inventoryItemSchema = z
  .object({
    code: codeSchema,
    nameEn: z.string().trim().min(2).max(200),
    nameAr: z.string().trim().min(2).max(200),
    categoryId: uuidSchema,
    unitId: uuidSchema,
    description: optionalText,
    manufacturer: z.string().trim().max(120).nullable().optional(),
    model: z.string().trim().max(120).nullable().optional(),
    barcode: z.string().trim().max(120).nullable().optional(),
    trackingType: z.enum(['CONSUMABLE', 'FIXED_ASSET', 'BOTH']).optional(),
    reorderLevel: z.number().int().min(0).max(1_000_000).optional(),
    maximumLevel: z.number().int().min(0).max(1_000_000).nullable().optional(),
    reorderQuantity: z.number().int().min(0).max(1_000_000).optional(),
    defaultUnitCostMinor: z.number().int().min(0).max(9_000_000_000_000).optional(),
    currencyCode: iso4217CurrencyCodeSchema.nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export const inventoryItemUpdateSchema = inventoryItemSchema
  .partial()
  .extend({ id: uuidSchema })
  .strict();

export const warehouseSchema = z
  .object({
    branchId: uuidSchema,
    code: codeSchema,
    nameEn: z.string().trim().min(2).max(160),
    nameAr: z.string().trim().min(2).max(160),
    location: z.string().trim().max(200).nullable().optional(),
    responsibleEmployeeId: uuidSchema.nullable().optional(),
    status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
    notes: optionalText,
  })
  .strict();

export const warehouseUpdateSchema = warehouseSchema.partial().extend({ id: uuidSchema }).strict();

export const warehouseLocationSchema = z
  .object({
    warehouseId: uuidSchema,
    code: codeSchema,
    nameEn: z.string().trim().min(1).max(120),
    nameAr: z.string().trim().min(1).max(120),
    isActive: z.boolean().optional(),
  })
  .strict();

const requisitionLineSchema = z
  .object({
    itemId: uuidSchema.nullable().optional(),
    description: optionalText,
    quantity: quantitySchema,
    estimatedUnitPrice: decimalSchema.nullable().optional(),
  })
  .strict();

export const requisitionCreateSchema = z
  .object({
    branchId: uuidSchema,
    departmentId: uuidSchema.nullable().optional(),
    requestingEmployeeId: uuidSchema,
    requestDate: dateSchema,
    requiredDate: dateSchema.nullable().optional(),
    justification: optionalText,
    priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']).optional(),
    currencyCode: iso4217CurrencyCodeSchema,
    lines: z.array(requisitionLineSchema).min(1).max(200),
  })
  .strict();

export const requisitionActionSchema = z
  .object({
    action: z.enum(['SUBMIT', 'REVIEW', 'APPROVE', 'RETURN', 'REJECT', 'CANCEL']),
    reason: z.string().trim().min(3).max(2000).nullable().optional(),
  })
  .strict();

const quotationLineSchema = z
  .object({
    itemId: uuidSchema.nullable().optional(),
    description: optionalText,
    quantity: quantitySchema,
    unitPrice: decimalSchema,
  })
  .strict();

export const quotationCreateSchema = z
  .object({
    branchId: uuidSchema,
    requisitionId: uuidSchema.nullable().optional(),
    supplierId: uuidSchema,
    quotationReference: z.string().trim().min(2).max(80),
    quotationDate: dateSchema,
    validUntil: dateSchema.nullable().optional(),
    currencyCode: iso4217CurrencyCodeSchema,
    deliveryDays: z.number().int().min(0).max(3650).nullable().optional(),
    paymentTerms: z.string().trim().max(200).nullable().optional(),
    additionalCost: decimalSchema.optional(),
    notes: optionalText,
    lines: z.array(quotationLineSchema).min(1).max(200),
  })
  .strict();

export const quotationSelectSchema = z
  .object({ reason: z.string().trim().min(5).max(2000) })
  .strict();

export const purchaseOrderCreateSchema = z
  .object({
    branchId: uuidSchema,
    requisitionId: uuidSchema.nullable().optional(),
    quotationId: uuidSchema.nullable().optional(),
    supplierId: uuidSchema,
    orderDate: dateSchema,
    expectedDate: dateSchema.nullable().optional(),
    currencyCode: iso4217CurrencyCodeSchema,
    discount: decimalSchema.optional(),
    additionalCost: decimalSchema.optional(),
    paymentTerms: z.string().trim().max(200).nullable().optional(),
    deliveryAddress: z.string().trim().max(500).nullable().optional(),
    lines: z
      .array(
        z
          .object({
            itemId: uuidSchema,
            description: optionalText,
            quantity: quantitySchema,
            unitPrice: decimalSchema,
            discount: decimalSchema.optional(),
          })
          .strict(),
      )
      .min(1)
      .max(200),
  })
  .strict();

export const purchaseOrderActionSchema = z
  .object({
    action: z.enum(['SUBMIT', 'APPROVE', 'RETURN', 'SEND', 'CLOSE', 'CANCEL']),
    reason: z.string().trim().min(3).max(2000).nullable().optional(),
  })
  .strict();

const receiptLineSchema = z
  .object({
    purchaseOrderLineId: uuidSchema,
    receivedQuantity: quantitySchema,
    acceptedQuantity: z.number().int().min(0).max(1_000_000),
    rejectedQuantity: z.number().int().min(0).max(1_000_000).optional(),
    damagedQuantity: z.number().int().min(0).max(1_000_000).optional(),
    batchNumber: z.string().trim().max(120).nullable().optional(),
    serialNumber: z.string().trim().max(120).nullable().optional(),
    inspectionNotes: optionalText,
  })
  .strict();

export const receiptCreateSchema = z
  .object({
    branchId: uuidSchema,
    purchaseOrderId: uuidSchema,
    warehouseId: uuidSchema,
    receivedDate: dateSchema,
    receivedBy: uuidSchema,
    inspectedBy: uuidSchema.nullable().optional(),
    notes: optionalText,
    lines: z.array(receiptLineSchema).min(1).max(200),
    exceptionApproved: z.boolean().optional(),
  })
  .strict();

export const stockIssueCreateSchema = z
  .object({
    branchId: uuidSchema,
    warehouseId: uuidSchema,
    departmentId: uuidSchema.nullable().optional(),
    requestingEmployeeId: uuidSchema,
    receivingEmployeeId: uuidSchema.nullable().optional(),
    purpose: optionalText,
    requiredDate: dateSchema.nullable().optional(),
    lines: z
      .array(z.object({ itemId: uuidSchema, requestedQuantity: quantitySchema }).strict())
      .min(1)
      .max(200),
  })
  .strict();

export const stockIssueActionSchema = z
  .object({
    action: z.enum(['SUBMIT', 'APPROVE', 'REJECT', 'ISSUE', 'ACKNOWLEDGE', 'CANCEL']),
    reason: z.string().trim().min(3).max(2000).nullable().optional(),
    lines: z
      .array(
        z.object({ lineId: uuidSchema, quantity: z.number().int().min(0).max(1_000_000) }).strict(),
      )
      .optional(),
  })
  .strict();

export const stockTransferCreateSchema = z
  .object({
    branchId: uuidSchema,
    fromWarehouseId: uuidSchema,
    toWarehouseId: uuidSchema,
    reason: optionalText,
    lines: z
      .array(z.object({ itemId: uuidSchema, quantity: quantitySchema }).strict())
      .min(1)
      .max(200),
  })
  .strict();

export const stockTransferActionSchema = z
  .object({
    action: z.enum(['SUBMIT', 'APPROVE', 'DISPATCH', 'RECEIVE', 'CLOSE', 'REJECT', 'CANCEL']),
    reason: z.string().trim().min(3).max(2000).nullable().optional(),
    lines: z
      .array(
        z
          .object({
            lineId: uuidSchema,
            receivedQuantity: z.number().int().min(0).max(1_000_000),
            discrepancyQuantity: z.number().int().min(0).max(1_000_000).optional(),
          })
          .strict(),
      )
      .optional(),
  })
  .strict();

export const stockAdjustmentCreateSchema = z
  .object({
    branchId: uuidSchema,
    warehouseId: uuidSchema,
    adjustmentType: z.enum(STOCK_ADJUSTMENT_TYPES),
    reason: z.string().trim().min(3).max(2000),
    lines: z
      .array(
        z
          .object({
            itemId: uuidSchema,
            quantity: quantitySchema,
            unitCost: decimalSchema.nullable().optional(),
            reason: z.string().trim().max(500).nullable().optional(),
          })
          .strict(),
      )
      .min(1)
      .max(200),
  })
  .strict();

export const stockAdjustmentActionSchema = z
  .object({
    action: z.enum(['APPROVE', 'POST', 'CANCEL']),
    reason: z.string().trim().max(2000).nullable().optional(),
  })
  .strict();

export const stockCountCreateSchema = z
  .object({
    branchId: uuidSchema,
    warehouseId: uuidSchema,
    countDate: dateSchema,
    notes: optionalText,
    itemIds: z.array(uuidSchema).min(1).max(500),
  })
  .strict();

export const stockCountRecordSchema = z
  .object({
    lines: z
      .array(
        z
          .object({
            lineId: uuidSchema,
            countedQuantity: z.number().int().min(0).max(1_000_000),
            discrepancyReason: z.string().trim().max(500).nullable().optional(),
          })
          .strict(),
      )
      .min(1)
      .max(500),
  })
  .strict();

export const stockCountActionSchema = z
  .object({
    action: z.enum(['SUBMIT', 'APPROVE', 'POST', 'CANCEL']),
    reason: z.string().trim().max(2000).nullable().optional(),
  })
  .strict();

export const fixedAssetCategorySchema = z
  .object({
    code: codeSchema,
    nameEn: z.string().trim().min(2).max(120),
    nameAr: z.string().trim().min(2).max(120),
    isActive: z.boolean().optional(),
  })
  .strict();

export const fixedAssetSchema = z
  .object({
    branchId: uuidSchema,
    assetNumber: z.string().trim().max(60).nullable().optional(),
    nameEn: z.string().trim().min(2).max(200),
    nameAr: z.string().trim().min(2).max(200),
    categoryId: uuidSchema,
    manufacturer: z.string().trim().max(120).nullable().optional(),
    model: z.string().trim().max(120).nullable().optional(),
    serialNumber: z.string().trim().max(120).nullable().optional(),
    acquisitionDate: dateSchema,
    acquisitionCost: decimalSchema,
    currencyCode: iso4217CurrencyCodeSchema,
    supplierId: uuidSchema.nullable().optional(),
    purchaseOrderId: uuidSchema.nullable().optional(),
    warehouseId: uuidSchema.nullable().optional(),
    location: z.string().trim().max(200).nullable().optional(),
    departmentId: uuidSchema.nullable().optional(),
    custodianEmployeeId: uuidSchema.nullable().optional(),
    condition: z.enum(ASSET_CONDITIONS).optional(),
    operationalStatus: z.enum(ASSET_OPERATIONAL_STATUSES).optional(),
    warrantyStart: dateSchema.nullable().optional(),
    warrantyEnd: dateSchema.nullable().optional(),
    notes: optionalText,
    vehicleId: uuidSchema.nullable().optional(),
  })
  .strict();

export const fixedAssetAssignmentSchema = z
  .object({
    assignmentType: z.enum(ASSET_ASSIGNMENT_TYPES),
    newCustodianId: uuidSchema.nullable().optional(),
    newLocation: z.string().trim().max(200).nullable().optional(),
    newDepartmentId: uuidSchema.nullable().optional(),
    effectiveDate: dateSchema,
    reason: z.string().trim().min(3).max(2000),
  })
  .strict();

export const fixedAssetMaintenanceSchema = z
  .object({
    maintenanceType: z.enum(ASSET_MAINTENANCE_TYPES),
    status: z.enum(['REQUESTED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED']).optional(),
    requestDate: dateSchema,
    workPerformed: optionalText,
    serviceProvider: z.string().trim().max(200).nullable().optional(),
    cost: decimalSchema.nullable().optional(),
    currencyCode: iso4217CurrencyCodeSchema.nullable().optional(),
    startDate: dateSchema.nullable().optional(),
    completionDate: dateSchema.nullable().optional(),
    nextServiceDate: dateSchema.nullable().optional(),
    warrantyClaim: z.boolean().optional(),
    notes: optionalText,
  })
  .strict();

export const fixedAssetAuditCreateSchema = z
  .object({
    branchId: uuidSchema,
    auditDate: dateSchema,
    notes: optionalText,
    assetIds: z.array(uuidSchema).min(1).max(500),
  })
  .strict();

export const fixedAssetAuditRecordSchema = z
  .object({
    lines: z
      .array(
        z
          .object({
            lineId: uuidSchema,
            present: z.boolean(),
            actualStatus: z.enum(ASSET_OPERATIONAL_STATUSES).nullable().optional(),
            actualLocation: z.string().trim().max(200).nullable().optional(),
            notes: z.string().trim().max(500).nullable().optional(),
          })
          .strict(),
      )
      .min(1)
      .max(500),
  })
  .strict();

export const fixedAssetDisposalSchema = z
  .object({
    reason: z.string().trim().min(3).max(2000),
    disposalDate: dateSchema,
    disposalMethod: z.enum(['SALE', 'SCRAP', 'DONATION', 'TRANSFER', 'WRITE_OFF', 'OTHER']),
    proceeds: decimalSchema.nullable().optional(),
    currencyCode: iso4217CurrencyCodeSchema.nullable().optional(),
    notes: optionalText,
  })
  .strict();

export const fixedAssetDisposalActionSchema = z
  .object({
    action: z.enum(['APPROVE', 'COMPLETE', 'CANCEL']),
    reason: z.string().trim().max(2000).nullable().optional(),
  })
  .strict();

export const procurementListQuerySchema = z
  .object({
    branchId: uuidSchema.optional(),
    page: z.coerce.number().int().min(1).optional(),
    pageSize: z.coerce.number().int().min(1).max(100).optional(),
    search: z.string().trim().max(120).optional(),
    status: z.string().trim().max(40).optional(),
    warehouseId: uuidSchema.optional(),
    itemId: uuidSchema.optional(),
    supplierId: uuidSchema.optional(),
    from: z.string().trim().optional(),
    to: z.string().trim().optional(),
    lowStock: z.coerce.boolean().optional(),
    operationalStatus: z.string().trim().max(40).optional(),
    categoryId: uuidSchema.optional(),
    movementType: z.string().trim().max(40).optional(),
    purchaseOrderId: uuidSchema.optional(),
    requisitionId: uuidSchema.optional(),
  })
  .strict();

export const procurementReportQuerySchema = procurementListQuerySchema.extend({
  report: z.enum(INVENTORY_REPORT_TYPES),
  format: z.enum(['json', 'csv']).optional(),
});

export const procurementDocumentSchema = z
  .object({
    entityType: z.enum([
      'supplier',
      'requisition',
      'quotation',
      'purchase_order',
      'receipt',
      'asset',
    ]),
    entityId: uuidSchema,
    attachmentId: uuidSchema,
    documentType: z.string().trim().min(2).max(80),
    notes: optionalText,
  })
  .strict();
