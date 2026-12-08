import { z } from 'zod';
import { iso4217CurrencyCodeSchema, uuidSchema } from '@sms/validation';
import {
  COST_STATUSES,
  COST_TYPES,
  COMPONENT_TYPES,
  FACILITY_STATUSES,
  FACILITY_TYPES,
  PREVENTIVE_FREQUENCIES,
} from './constants';

const optionalText = z.string().trim().max(4000).nullable().optional();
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
const dateSchema = z.string().trim().min(1).max(40);
const optionalDate = z.string().trim().min(1).max(40).nullable().optional();
const nonNegativeMinor = z.number().int().min(0).max(9_000_000_000_000);

export const facilitySettingsUpdateSchema = z
  .object({
    branchId: uuidSchema,
    currencyCode: iso4217CurrencyCodeSchema,
    requestPrefix: prefixSchema.optional(),
    workOrderPrefix: prefixSchema.optional(),
    planPrefix: prefixSchema.optional(),
    inspectionPrefix: prefixSchema.optional(),
    contractPrefix: prefixSchema.optional(),
    defaultResponseHours: z.number().int().min(1).max(8760).optional(),
    defaultCompletionDays: z.number().int().min(1).max(365).optional(),
    requireSeparateApprover: z.boolean().optional(),
    allowSelfApproval: z.boolean().optional(),
    safetyVerificationRequired: z.boolean().optional(),
    autoGeneratePreventive: z.boolean().optional(),
    preventiveHorizonDays: z.number().int().min(0).max(365).optional(),
    notes: optionalText,
  })
  .strict();

export const facilityTypeSchema = z
  .object({
    code: codeSchema,
    nameEn: z.string().trim().min(2).max(200),
    nameAr: z.string().trim().min(2).max(200),
    category: z.enum(FACILITY_TYPES),
    isActive: z.boolean().optional(),
  })
  .strict();

export const facilityTypeUpdateSchema = facilityTypeSchema.partial().extend({ id: uuidSchema });

export const maintenanceCategorySchema = z
  .object({
    code: codeSchema,
    nameEn: z.string().trim().min(2).max(200),
    nameAr: z.string().trim().min(2).max(200),
    isSafetyCritical: z.boolean().optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export const maintenancePrioritySchema = z
  .object({
    code: codeSchema,
    nameEn: z.string().trim().min(2).max(200),
    nameAr: z.string().trim().min(2).max(200),
    level: z.number().int().min(1).max(9),
    color: z.string().trim().max(20).nullable().optional(),
    responseHours: z.number().int().min(1).max(8760).nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export const facilitySchema = z
  .object({
    branchId: uuidSchema,
    code: codeSchema,
    nameEn: z.string().trim().min(2).max(200),
    nameAr: z.string().trim().min(2).max(200),
    facilityTypeId: uuidSchema,
    parentId: uuidSchema.nullable().optional(),
    classroomId: uuidSchema.nullable().optional(),
    building: z.string().trim().max(200).nullable().optional(),
    floor: z.string().trim().max(100).nullable().optional(),
    zone: z.string().trim().max(100).nullable().optional(),
    roomNumber: z.string().trim().max(100).nullable().optional(),
    location: z.string().trim().max(300).nullable().optional(),
    capacity: z.number().int().min(0).max(100000).nullable().optional(),
    status: z.enum(FACILITY_STATUSES).optional(),
    departmentId: uuidSchema.nullable().optional(),
    responsibleEmployeeId: uuidSchema.nullable().optional(),
    description: optionalText,
  })
  .strict();

export const facilityUpdateSchema = facilitySchema
  .omit({ branchId: true, code: true })
  .partial()
  .extend({
    id: uuidSchema,
    isActive: z.boolean().optional(),
  });

export const facilityComponentSchema = z
  .object({
    facilityId: uuidSchema,
    code: codeSchema,
    nameEn: z.string().trim().min(2).max(200),
    nameAr: z.string().trim().min(2).max(200),
    componentType: z.enum(COMPONENT_TYPES),
    fixedAssetId: uuidSchema.nullable().optional(),
    installationDate: optionalDate,
    manufacturer: z.string().trim().max(200).nullable().optional(),
    model: z.string().trim().max(200).nullable().optional(),
    serialNumber: z.string().trim().max(200).nullable().optional(),
    status: z.string().trim().max(40).optional(),
    inspectionRequirements: optionalText,
    warrantyStart: optionalDate,
    warrantyEnd: optionalDate,
    notes: optionalText,
  })
  .strict();

export const facilityRestrictionSchema = z
  .object({
    facilityId: uuidSchema,
    componentId: uuidSchema.nullable().optional(),
    restrictionType: z.enum(['UNSAFE', 'UNAVAILABLE', 'RESTRICTED']),
    reason: z.string().trim().min(3).max(2000),
    startsAt: optionalDate,
    endsAt: optionalDate,
  })
  .strict();

export const facilityRestrictionClearSchema = z
  .object({ reason: z.string().trim().min(3).max(2000) })
  .strict();

export const facilityDowntimeSchema = z
  .object({
    facilityId: uuidSchema,
    startAt: dateSchema,
    endAt: optionalDate,
    reason: z.string().trim().min(3).max(2000),
    operationalImpact: optionalText,
    workOrderId: uuidSchema.nullable().optional(),
  })
  .strict();

export const facilityAvailabilitySchema = z
  .object({
    facilityId: uuidSchema,
    status: z.enum(FACILITY_STATUSES),
    reason: z.string().trim().min(3).max(2000),
  })
  .strict();

export const maintenanceTeamSchema = z
  .object({
    branchId: uuidSchema,
    code: codeSchema,
    nameEn: z.string().trim().min(2).max(200),
    nameAr: z.string().trim().min(2).max(200),
    supervisorEmployeeId: uuidSchema.nullable().optional(),
  })
  .strict();

export const maintenanceTeamMemberSchema = z
  .object({
    teamId: uuidSchema,
    employeeId: uuidSchema,
    memberRole: z.string().trim().max(80).optional(),
  })
  .strict();

export const maintenanceRequestSchema = z
  .object({
    branchId: uuidSchema,
    facilityId: uuidSchema,
    componentId: uuidSchema.nullable().optional(),
    fixedAssetId: uuidSchema.nullable().optional(),
    requestedByEmployeeId: uuidSchema.nullable().optional(),
    requestDate: optionalDate,
    categoryId: uuidSchema,
    description: z.string().trim().min(5).max(4000),
    location: z.string().trim().max(300).nullable().optional(),
    priorityId: uuidSchema,
    operationalImpact: optionalText,
    safetyRisk: z.boolean().optional(),
    preferredServiceDate: optionalDate,
    submit: z.boolean().optional(),
  })
  .strict();

export const maintenanceRequestUpdateSchema = z
  .object({
    id: uuidSchema,
    description: z.string().trim().min(5).max(4000).optional(),
    location: z.string().trim().max(300).nullable().optional(),
    priorityId: uuidSchema.optional(),
    operationalImpact: optionalText,
    safetyRisk: z.boolean().optional(),
    preferredServiceDate: optionalDate,
  })
  .strict();

export const maintenanceRequestActionSchema = z
  .object({
    action: z.enum([
      'SUBMIT',
      'REVIEW',
      'APPROVE',
      'REJECT',
      'CANCEL',
      'START',
      'HOLD',
      'RESUME',
      'COMPLETE',
      'VERIFY',
      'CLOSE',
    ]),
    reason: z.string().trim().max(2000).nullable().optional(),
  })
  .strict();

export const workOrderCreateSchema = z
  .object({
    approve: z.boolean().optional(),
    teamId: uuidSchema.nullable().optional(),
    assignedEmployeeId: uuidSchema.nullable().optional(),
    plannedStart: optionalDate,
    targetCompletion: optionalDate,
    instructions: optionalText,
    estimatedCostMinor: nonNegativeMinor.optional(),
  })
  .strict();

export const workOrderActionSchema = z
  .object({
    action: z.enum([
      'APPROVE',
      'ASSIGN',
      'SCHEDULE',
      'START',
      'WAIT_PARTS',
      'WAIT_SUPPLIER',
      'HOLD',
      'RESUME',
      'COMPLETE',
      'VERIFY',
      'CLOSE',
      'REOPEN',
      'CANCEL',
    ]),
    reason: z.string().trim().max(2000).nullable().optional(),
    teamId: uuidSchema.nullable().optional(),
    assignedEmployeeId: uuidSchema.nullable().optional(),
    plannedStart: optionalDate,
    targetCompletion: optionalDate,
    completionNotes: z.string().trim().max(4000).nullable().optional(),
    inspectionResult: z.enum(['PASS', 'FAIL', 'NOT_APPLICABLE']).nullable().optional(),
  })
  .strict();

export const workOrderMaterialSchema = z
  .object({
    warehouseId: uuidSchema,
    lines: z
      .array(
        z
          .object({
            itemId: uuidSchema,
            requestedQuantity: z.number().int().min(1).max(1_000_000),
          })
          .strict(),
      )
      .min(1)
      .max(100),
  })
  .strict();

export const maintenanceCostSchema = z
  .object({
    costType: z.enum(COST_TYPES),
    status: z.enum(COST_STATUSES),
    amountMinor: nonNegativeMinor,
    currencyCode: iso4217CurrencyCodeSchema,
    supplierId: uuidSchema.nullable().optional(),
    reference: z.string().trim().max(200).nullable().optional(),
    notes: optionalText,
    incurredDate: optionalDate,
  })
  .strict();

export const contractorServiceSchema = z
  .object({
    supplierId: uuidSchema,
    contractId: uuidSchema.nullable().optional(),
    serviceType: z.string().trim().min(2).max(200),
    serviceDate: dateSchema,
    quotationMinor: nonNegativeMinor.nullable().optional(),
    actualCostMinor: nonNegativeMinor.nullable().optional(),
    currencyCode: iso4217CurrencyCodeSchema.nullable().optional(),
    warrantyUntil: optionalDate,
    evidenceAttachmentId: uuidSchema.nullable().optional(),
    notes: optionalText,
  })
  .strict();

export const contractorServiceReviewSchema = z
  .object({
    accepted: z.boolean().optional(),
    notes: optionalText,
  })
  .strict();

export const maintenanceContractSchema = z
  .object({
    branchId: uuidSchema,
    supplierId: uuidSchema,
    title: z.string().trim().min(2).max(300),
    contractType: z.string().trim().min(2).max(100),
    startDate: dateSchema,
    endDate: dateSchema,
    coverageDetails: optionalText,
    responseHours: z.number().int().min(1).max(8760).nullable().optional(),
    serviceFrequency: z.string().trim().max(100).nullable().optional(),
    attachmentId: uuidSchema.nullable().optional(),
    notes: optionalText,
    coverages: z
      .array(
        z
          .object({
            facilityId: uuidSchema.nullable().optional(),
            componentId: uuidSchema.nullable().optional(),
            fixedAssetId: uuidSchema.nullable().optional(),
            notes: optionalText,
          })
          .strict(),
      )
      .max(200)
      .optional(),
  })
  .strict();

export const preventivePlanSchema = z
  .object({
    branchId: uuidSchema,
    facilityId: uuidSchema.nullable().optional(),
    componentId: uuidSchema.nullable().optional(),
    fixedAssetId: uuidSchema.nullable().optional(),
    categoryId: uuidSchema,
    title: z.string().trim().min(2).max(300),
    taskDescription: z.string().trim().min(5).max(4000),
    frequency: z.enum(PREVENTIVE_FREQUENCIES),
    intervalDays: z.number().int().min(1).max(3650).nullable().optional(),
    lastCompletedDate: optionalDate,
    nextDueDate: dateSchema,
    teamId: uuidSchema.nullable().optional(),
    checklistTemplateId: uuidSchema.nullable().optional(),
    estimatedMinutes: z.number().int().min(1).max(100000).nullable().optional(),
    requiredMaterialsNotes: optionalText,
    approvalRequired: z.boolean().optional(),
  })
  .strict();

export const preventivePlanUpdateSchema = z
  .object({
    title: z.string().trim().min(2).max(300).optional(),
    taskDescription: z.string().trim().min(5).max(4000).optional(),
    frequency: z.enum(PREVENTIVE_FREQUENCIES).optional(),
    intervalDays: z.number().int().min(1).max(3650).nullable().optional(),
    nextDueDate: z.string().trim().min(1).max(40).optional(),
    teamId: uuidSchema.nullable().optional(),
    checklistTemplateId: uuidSchema.nullable().optional(),
    estimatedMinutes: z.number().int().min(1).max(100000).nullable().optional(),
    requiredMaterialsNotes: optionalText,
    approvalRequired: z.boolean().optional(),
    isActive: z.boolean().optional(),
    reason: z.string().trim().max(2000).nullable().optional(),
  })
  .strict();

export const checklistTemplateSchema = z
  .object({
    branchId: uuidSchema,
    code: codeSchema,
    nameEn: z.string().trim().min(2).max(200),
    nameAr: z.string().trim().min(2).max(200),
    checklistType: z.string().trim().min(2).max(100),
    description: optionalText,
    items: z
      .array(
        z
          .object({
            itemEn: z.string().trim().min(2).max(500),
            itemAr: z.string().trim().min(2).max(500),
            expectedCondition: optionalText,
            safetyCritical: z.boolean().optional(),
            photoRequired: z.boolean().optional(),
          })
          .strict(),
      )
      .min(1)
      .max(200),
  })
  .strict();

export const inspectionCreateSchema = z
  .object({
    branchId: uuidSchema,
    templateId: uuidSchema.nullable().optional(),
    facilityId: uuidSchema.nullable().optional(),
    componentId: uuidSchema.nullable().optional(),
    fixedAssetId: uuidSchema.nullable().optional(),
    workOrderId: uuidSchema.nullable().optional(),
    inspectorEmployeeId: uuidSchema,
    inspectionDate: optionalDate,
    notes: optionalText,
  })
  .strict();

export const inspectionCompleteSchema = z
  .object({
    items: z
      .array(
        z
          .object({
            sequence: z.number().int().min(1),
            actualCondition: optionalText,
            result: z.enum(['PASS', 'FAIL', 'NOT_APPLICABLE']),
            notes: optionalText,
            attachmentId: uuidSchema.nullable().optional(),
          })
          .strict(),
      )
      .min(1)
      .max(200),
    notes: optionalText,
    exceptionReason: z.string().trim().max(2000).nullable().optional(),
  })
  .strict();

export const maintenanceDocumentSchema = z
  .object({
    entityType: z.enum([
      'facility',
      'facility_component',
      'maintenance_request',
      'work_order',
      'maintenance_inspection',
      'maintenance_contract',
      'contractor_service',
      'preventive_plan',
    ]),
    entityId: uuidSchema,
    attachmentId: uuidSchema,
    documentType: z.string().trim().min(2).max(100),
    notes: optionalText,
  })
  .strict();

export const maintenanceListQuerySchema = z
  .object({
    branchId: uuidSchema.optional(),
    status: z.string().trim().max(40).optional(),
    priorityId: uuidSchema.optional(),
    typeId: uuidSchema.optional(),
    facilityId: uuidSchema.optional(),
    assetId: uuidSchema.optional(),
    assignedEmployeeId: uuidSchema.optional(),
    from: z.string().trim().max(40).optional(),
    to: z.string().trim().max(40).optional(),
    search: z.string().trim().max(200).optional(),
    page: z.coerce.number().int().min(1).optional(),
    pageSize: z.coerce.number().int().min(1).max(100).optional(),
  })
  .strict();

export const maintenanceReportQuerySchema = z
  .object({
    report: z.enum([
      'FACILITY_DIRECTORY',
      'REQUESTS',
      'WORK_ORDERS',
      'PREVENTIVE_COMPLIANCE',
      'OVERDUE_MAINTENANCE',
      'TECHNICIAN_WORKLOAD',
      'CONTRACTOR_PERFORMANCE',
      'SPARE_PARTS',
      'COSTS',
      'DOWNTIME',
      'WARRANTY_EXPIRY',
      'ASSET_HISTORY',
    ]),
    branchId: uuidSchema.optional(),
    facilityId: uuidSchema.optional(),
    assetId: uuidSchema.optional(),
    assignedEmployeeId: uuidSchema.optional(),
    from: z.string().trim().max(40).optional(),
    to: z.string().trim().max(40).optional(),
    format: z.enum(['json', 'csv']).optional(),
  })
  .strict();
