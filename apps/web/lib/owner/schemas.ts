import { z } from 'zod';
import { iso4217CurrencyCodeSchema, uuidSchema } from '@sms/validation';
import { OWNER_PRIORITIES } from './constants';

const optionalText = z.string().trim().max(4000).nullable().optional();
const reasonSchema = z.string().trim().min(3).max(4000);
const amountSchema = z.number().int().min(0).max(9_000_000_000_000);
const positiveAmountSchema = z.number().int().min(1).max(9_000_000_000_000);
const dateSchema = z.coerce.date();

export const ownerSettingsSchema = z
  .object({
    segregationOfDuties: z.boolean(),
    allowSelfApproval: z.boolean(),
    requireDecisionAck: z.boolean(),
    requireExecutionProof: z.boolean(),
  })
  .strict();

export const ownerAuthorityGrantSchema = z
  .object({
    userId: uuidSchema,
    notes: optionalText,
  })
  .strict();

export const ownerAuthorityRevokeSchema = z
  .object({
    reason: reasonSchema,
  })
  .strict();

export const ownerApprovalLimitSchema = z
  .object({
    branchId: uuidSchema.nullable().optional(),
    categoryCode: z.string().trim().min(2).max(80).nullable().optional(),
    requestType: z.string().trim().min(2).max(80).nullable().optional(),
    currencyCode: iso4217CurrencyCodeSchema,
    maxAmountMinor: amountSchema.nullable().optional(),
    periodStart: dateSchema.nullable().optional(),
    periodEnd: dateSchema.nullable().optional(),
    approverRole: z.enum(['DELEGATE', 'OWNER']).default('DELEGATE'),
  })
  .strict();

export const ownerApprovalCreateSchema = z
  .object({
    categoryCode: z.string().trim().min(2).max(80),
    branchId: uuidSchema,
    requestType: z.string().trim().min(2).max(80),
    descriptionEn: z.string().trim().min(3).max(2000),
    descriptionAr: optionalText,
    justification: z.string().trim().min(10).max(4000),
    amountMinor: amountSchema.nullable().optional(),
    currencyCode: iso4217CurrencyCodeSchema.nullable().optional(),
    budgetLineId: uuidSchema.nullable().optional(),
    departmentId: uuidSchema.nullable().optional(),
    subjectEmployeeId: uuidSchema.nullable().optional(),
    sourceModule: z.string().trim().max(40).nullable().optional(),
    sourceEntityType: z.string().trim().max(60).nullable().optional(),
    sourceEntityId: z.string().trim().max(120).nullable().optional(),
    dueDate: dateSchema.nullable().optional(),
    documentIds: z.array(uuidSchema).max(30).default([]),
    submit: z.boolean().default(true),
  })
  .strict();

export const ownerApprovalActionSchema = z
  .object({
    action: z.enum([
      'SUBMIT',
      'REVIEW',
      'APPROVE',
      'REJECT',
      'RETURN',
      'REQUEST_INFO',
      'ESCALATE',
      'EXECUTE',
      'COMPLETE',
      'CANCEL',
    ]),
    reason: optionalText,
    reviewStage: z.enum(['DEPARTMENT', 'FINANCIAL', 'HR']).nullable().optional(),
    budgetOverrideReason: z.string().trim().max(2000).nullable().optional(),
    executedAmountMinor: positiveAmountSchema.nullable().optional(),
    executionReference: z.string().trim().min(2).max(120).nullable().optional(),
    executionDate: dateSchema.nullable().optional(),
    completionEvidence: z.string().trim().min(3).max(4000).nullable().optional(),
  })
  .strict();

export const ownerBudgetLineSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(2)
      .max(40)
      .regex(/^[A-Z0-9_-]+$/, 'Code must use uppercase letters, numbers, dashes, or underscores'),
    nameEn: z.string().trim().min(2).max(160),
    nameAr: z.string().trim().min(2).max(160),
    amountMinor: amountSchema,
    notes: optionalText,
  })
  .strict();

export const ownerBudgetCreateSchema = z
  .object({
    branchId: uuidSchema,
    academicYearId: uuidSchema.nullable().optional(),
    fiscalYear: z.number().int().min(2000).max(2200),
    nameEn: z.string().trim().min(2).max(160),
    nameAr: z.string().trim().min(2).max(160),
    currencyCode: iso4217CurrencyCodeSchema,
    notes: optionalText,
    lines: z.array(ownerBudgetLineSchema).min(1).max(100),
  })
  .strict();

export const ownerBudgetTransferSchema = z
  .object({
    fromLineId: uuidSchema,
    toLineId: uuidSchema,
    amountMinor: positiveAmountSchema,
    reason: reasonSchema,
  })
  .strict();

export const ownerDecisionCreateSchema = z
  .object({
    branchId: uuidSchema.nullable().optional(),
    allBranches: z.boolean().default(false),
    titleEn: z.string().trim().min(3).max(300),
    titleAr: z.string().trim().min(3).max(300),
    bodyEn: z.string().trim().min(10).max(10000),
    bodyAr: z.string().trim().min(10).max(10000),
    effectiveDate: dateSchema.nullable().optional(),
    priority: z.enum(OWNER_PRIORITIES).default('NORMAL'),
    assignedToUserId: uuidSchema.nullable().optional(),
    dueDate: dateSchema.nullable().optional(),
    scopeBranchIds: z.array(uuidSchema).max(100).default([]),
    scopeDepartmentIds: z.array(uuidSchema).max(100).default([]),
  })
  .strict();

export const ownerDecisionActionSchema = z
  .object({
    action: z.enum(['ISSUE', 'ACKNOWLEDGE', 'START', 'COMPLETE', 'CANCEL']),
    reason: optionalText,
    completionEvidence: z.string().trim().max(4000).nullable().optional(),
    note: z.string().trim().max(2000).nullable().optional(),
  })
  .strict();

export const ownerDelegationCreateSchema = z
  .object({
    delegateUserId: uuidSchema,
    categoryCode: z.string().trim().min(2).max(80).nullable().optional(),
    requestType: z.string().trim().min(2).max(80).nullable().optional(),
    branchId: uuidSchema.nullable().optional(),
    allBranches: z.boolean().default(false),
    maxAmountMinor: amountSchema.nullable().optional(),
    currencyCode: iso4217CurrencyCodeSchema.nullable().optional(),
    startsAt: dateSchema,
    endsAt: dateSchema,
    notes: optionalText,
  })
  .strict();

export const ownerDelegationRevokeSchema = z
  .object({
    reason: reasonSchema,
  })
  .strict();

export const ownerListQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).max(100000).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(25),
    status: z.string().trim().max(40).optional(),
    categoryCode: z.string().trim().max(80).optional(),
    branchId: uuidSchema.optional(),
    q: z.string().trim().max(160).optional(),
  })
  .strict();

export const ownerBudgetListQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).max(100000).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(25),
    status: z.string().trim().max(40).optional(),
    branchId: uuidSchema.optional(),
    fiscalYear: z.coerce.number().int().min(2000).max(2200).optional(),
  })
  .strict();

export const ownerDecisionListQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).max(100000).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(25),
    status: z.string().trim().max(40).optional(),
    branchId: uuidSchema.optional(),
    q: z.string().trim().max(160).optional(),
    assignedToMe: z.coerce.boolean().optional(),
  })
  .strict();

export const ownerDelegationListQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).max(100000).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(25),
    activeOnly: z.coerce.boolean().optional(),
    branchId: uuidSchema.optional(),
  })
  .strict();

export const ownerHistoryQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).max(100000).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(25),
    type: z.enum(['APPROVAL', 'DECISION', 'BUDGET']).optional(),
  })
  .strict();

export const ownerOversightQuerySchema = z
  .object({
    fiscalYear: z.coerce.number().int().min(2000).max(2200).optional(),
  })
  .strict();
