import { z } from 'zod';
import { iso4217CurrencyCodeSchema, uuidSchema } from '@sms/validation';
import {
  ADJUSTMENT_TYPES,
  DISCOUNT_TYPES,
  FINANCE_REPORT_TYPES,
  INVOICE_STATUSES,
  PAYMENT_METHOD_KINDS,
  PAYMENT_STATUSES,
} from './constants';

const optionalText = z.string().trim().max(2000).nullable().optional();
const reasonSchema = z.string().trim().min(3).max(2000);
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
const dateSchema = z.coerce.date();
const moneyMinorSchema = z.number().int().min(0).max(9_000_000_000_000);
const positiveMoneyMinorSchema = z.number().int().min(1).max(9_000_000_000_000);

export const financeSettingsUpdateSchema = z
  .object({
    branchId: uuidSchema,
    defaultCurrencyCode: iso4217CurrencyCodeSchema,
    allowAdvancePayments: z.boolean(),
    allowCrossCurrencyAllocation: z.boolean().optional(),
    requireDiscountApproval: z.boolean(),
    requireRefundApproval: z.boolean(),
    requireReversalApproval: z.boolean(),
    invoicePrefix: prefixSchema,
    receiptPrefix: prefixSchema,
    creditNotePrefix: prefixSchema,
    refundPrefix: prefixSchema,
    documentPadding: z.number().int().min(1).max(12),
  })
  .strict();

export const academicYearFinanceConfigSchema = z
  .object({
    branchId: uuidSchema,
    academicYearId: uuidSchema,
    defaultCurrencyCode: iso4217CurrencyCodeSchema,
    invoiceDueDays: z.number().int().min(0).max(365),
    allowInstallments: z.boolean(),
    notes: optionalText,
  })
  .strict();

export const feeCategorySchema = z
  .object({
    code: codeSchema,
    nameEn: z.string().trim().min(2).max(120),
    nameAr: z.string().trim().min(2).max(120),
    description: optionalText,
    isActive: z.boolean().optional(),
  })
  .strict();

export const feeCategoryUpdateSchema = feeCategorySchema.partial().extend({
  id: uuidSchema,
});

export const feeItemSchema = z
  .object({
    categoryId: uuidSchema,
    code: codeSchema,
    nameEn: z.string().trim().min(2).max(120),
    nameAr: z.string().trim().min(2).max(120),
    description: optionalText,
    isActive: z.boolean().optional(),
  })
  .strict();

export const feeItemUpdateSchema = feeItemSchema.partial().extend({ id: uuidSchema });

export const paymentMethodSchema = z
  .object({
    code: codeSchema,
    nameEn: z.string().trim().min(2).max(120),
    nameAr: z.string().trim().min(2).max(120),
    kind: z.enum(PAYMENT_METHOD_KINDS),
    isCash: z.boolean(),
    isActive: z.boolean().optional(),
  })
  .strict();

export const paymentMethodUpdateSchema = paymentMethodSchema.partial().extend({ id: uuidSchema });

export const feeStructureSchema = z
  .object({
    branchId: uuidSchema,
    academicYearId: uuidSchema,
    stageId: uuidSchema.nullable().optional(),
    gradeId: uuidSchema.nullable().optional(),
    sectionId: uuidSchema.nullable().optional(),
    studentCategory: z.string().trim().max(80).nullable().optional(),
    feeItemId: uuidSchema,
    currencyCode: iso4217CurrencyCodeSchema,
    amountMinor: positiveMoneyMinorSchema,
    firstDueDate: dateSchema,
    installmentCount: z.number().int().min(1).max(24),
    installmentIntervalDays: z.number().int().min(1).max(365).default(30),
    notes: optionalText,
    isActive: z.boolean().optional(),
  })
  .strict();

export const feeStructureUpdateSchema = feeStructureSchema.partial().extend({ id: uuidSchema });

export const studentFinanceProfileSchema = z
  .object({
    studentId: uuidSchema,
    category: z.string().trim().max(80).nullable().optional(),
    notes: optionalText,
  })
  .strict();

export const studentFeeAssignmentSchema = z
  .object({
    studentId: uuidSchema,
    feeStructureId: uuidSchema,
    customAmountMinor: positiveMoneyMinorSchema,
    reason: reasonSchema,
    effectiveFrom: dateSchema,
    effectiveTo: dateSchema.nullable().optional(),
  })
  .strict();

export const studentFeeAssignmentActionSchema = z
  .object({
    action: z.enum(['APPROVE', 'REJECT', 'CANCEL']),
    reason: z.string().trim().max(2000).optional(),
  })
  .strict();

export const invoiceGenerateSchema = z
  .object({
    branchId: uuidSchema,
    academicYearId: uuidSchema,
    studentId: uuidSchema.optional(),
    sectionId: uuidSchema.optional(),
    gradeId: uuidSchema.optional(),
    billingPeriodKey: z.string().trim().min(1).max(80).default('ANNUAL'),
    autoIssue: z.boolean().default(false),
    notes: optionalText,
  })
  .strict();

export const invoiceCancelSchema = z
  .object({
    reason: reasonSchema,
  })
  .strict();

export const paymentAllocationSchema = z
  .object({
    invoiceId: uuidSchema,
    amountMinor: positiveMoneyMinorSchema,
  })
  .strict();

export const paymentCreateSchema = z
  .object({
    branchId: uuidSchema,
    studentId: uuidSchema,
    paymentDate: dateSchema,
    paymentMethodId: uuidSchema,
    currencyCode: iso4217CurrencyCodeSchema,
    amountMinor: positiveMoneyMinorSchema,
    reference: z.string().trim().max(120).nullable().optional(),
    notes: optionalText,
    idempotencyKey: z.string().trim().min(8).max(120),
    cashierSessionId: uuidSchema.nullable().optional(),
    allocations: z.array(paymentAllocationSchema).max(50).default([]),
  })
  .strict();

export const paymentReverseSchema = z
  .object({
    reason: reasonSchema,
  })
  .strict();

export const discountSchema = z
  .object({
    branchId: uuidSchema,
    studentId: uuidSchema,
    feeItemId: uuidSchema.nullable().optional(),
    invoiceId: uuidSchema.nullable().optional(),
    type: z.enum(DISCOUNT_TYPES),
    amountMinor: positiveMoneyMinorSchema.nullable().optional(),
    basisPoints: z.number().int().min(1).max(10000).nullable().optional(),
    reason: reasonSchema,
    effectiveFrom: dateSchema,
    effectiveTo: dateSchema.nullable().optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.type === 'FIXED' && !value.amountMinor) {
      ctx.addIssue({
        code: 'custom',
        message: 'A fixed discount requires amountMinor',
        path: ['amountMinor'],
      });
    }
    if (value.type === 'PERCENTAGE' && !value.basisPoints) {
      ctx.addIssue({
        code: 'custom',
        message: 'A percentage discount requires basisPoints',
        path: ['basisPoints'],
      });
    }
  });

export const discountActionSchema = z
  .object({
    action: z.enum(['APPROVE', 'REJECT', 'CANCEL']),
    reason: z.string().trim().max(2000).optional(),
  })
  .strict();

export const refundSchema = z
  .object({
    branchId: uuidSchema,
    studentId: uuidSchema,
    paymentId: uuidSchema.nullable().optional(),
    invoiceId: uuidSchema.nullable().optional(),
    amountMinor: positiveMoneyMinorSchema,
    currencyCode: iso4217CurrencyCodeSchema,
    paymentMethodId: uuidSchema.nullable().optional(),
    reason: reasonSchema,
  })
  .strict();

export const refundActionSchema = z
  .object({
    action: z.enum(['APPROVE', 'REJECT', 'EXECUTE', 'CANCEL']),
    reason: z.string().trim().max(2000).optional(),
  })
  .strict();

export const adjustmentSchema = z
  .object({
    invoiceId: uuidSchema,
    type: z.enum(ADJUSTMENT_TYPES),
    amountMinor: positiveMoneyMinorSchema,
    reason: reasonSchema,
  })
  .strict();

export const adjustmentActionSchema = z
  .object({
    action: z.enum(['APPROVE', 'REJECT', 'APPLY', 'CANCEL']),
    reason: z.string().trim().max(2000).optional(),
  })
  .strict();

export const cashierOpenSchema = z
  .object({
    branchId: uuidSchema,
    currencyCode: iso4217CurrencyCodeSchema,
    openingBalanceMinor: moneyMinorSchema,
  })
  .strict();

export const cashierCloseSchema = z
  .object({
    countedCashMinor: moneyMinorSchema,
    notes: z.string().trim().max(2000).optional(),
  })
  .strict();

export const cashierReviewSchema = z
  .object({
    notes: z.string().trim().max(2000).optional(),
  })
  .strict();

export const invoiceListQuerySchema = z
  .object({
    branchId: uuidSchema.optional(),
    academicYearId: uuidSchema.optional(),
    studentId: uuidSchema.optional(),
    status: z.enum(INVOICE_STATUSES).optional(),
    from: z.string().trim().max(40).optional(),
    to: z.string().trim().max(40).optional(),
    page: z.coerce.number().int().min(1).optional(),
    pageSize: z.coerce.number().int().min(1).max(100).optional(),
  })
  .strict();

export const paymentListQuerySchema = z
  .object({
    branchId: uuidSchema.optional(),
    studentId: uuidSchema.optional(),
    status: z.enum(PAYMENT_STATUSES).optional(),
    methodId: uuidSchema.optional(),
    from: z.string().trim().max(40).optional(),
    to: z.string().trim().max(40).optional(),
    page: z.coerce.number().int().min(1).optional(),
    pageSize: z.coerce.number().int().min(1).max(100).optional(),
  })
  .strict();

export const financeListQuerySchema = z
  .object({
    branchId: uuidSchema.optional(),
    status: z.string().trim().max(40).optional(),
    page: z.coerce.number().int().min(1).optional(),
    pageSize: z.coerce.number().int().min(1).max(100).optional(),
  })
  .strict();

export const reportQuerySchema = z
  .object({
    type: z.enum(FINANCE_REPORT_TYPES).default('STUDENT_STATEMENT'),
    branchId: uuidSchema.optional(),
    academicYearId: uuidSchema.optional(),
    studentId: uuidSchema.optional(),
    feeCategoryId: uuidSchema.optional(),
    paymentMethodId: uuidSchema.optional(),
    status: z.string().trim().max(40).optional(),
    from: dateSchema.optional(),
    to: dateSchema.optional(),
    page: z.coerce.number().int().min(1).optional(),
    pageSize: z.coerce.number().int().min(1).max(200).optional(),
  })
  .strict();

export type FinanceSettingsUpdateInput = z.infer<typeof financeSettingsUpdateSchema>;
export type AcademicYearFinanceConfigInput = z.infer<typeof academicYearFinanceConfigSchema>;
export type FeeCategoryInput = z.infer<typeof feeCategorySchema>;
export type FeeCategoryUpdateInput = z.infer<typeof feeCategoryUpdateSchema>;
export type FeeItemInput = z.infer<typeof feeItemSchema>;
export type FeeItemUpdateInput = z.infer<typeof feeItemUpdateSchema>;
export type PaymentMethodInput = z.infer<typeof paymentMethodSchema>;
export type PaymentMethodUpdateInput = z.infer<typeof paymentMethodUpdateSchema>;
export type FeeStructureInput = z.infer<typeof feeStructureSchema>;
export type FeeStructureUpdateInput = z.infer<typeof feeStructureUpdateSchema>;
export type StudentFinanceProfileInput = z.infer<typeof studentFinanceProfileSchema>;
export type StudentFeeAssignmentInput = z.infer<typeof studentFeeAssignmentSchema>;
export type InvoiceGenerateInput = z.infer<typeof invoiceGenerateSchema>;
export type PaymentCreateInput = z.infer<typeof paymentCreateSchema>;
export type DiscountInput = z.infer<typeof discountSchema>;
export type RefundInput = z.infer<typeof refundSchema>;
export type AdjustmentInput = z.infer<typeof adjustmentSchema>;
export type ReportQueryInput = z.infer<typeof reportQuerySchema>;

export const invoiceActionSchema = z
  .object({
    action: z.enum(['ISSUE', 'CANCEL']),
    reason: z.string().trim().max(2000).optional(),
  })
  .strict();

export const cashierActionSchema = z
  .object({
    action: z.enum(['CLOSE', 'REVIEW']),
    countedCashMinor: z.number().int().min(0).max(9_000_000_000_000).optional(),
    notes: z.string().trim().max(2000).optional(),
  })
  .strict();

export const feeStructureListQuerySchema = z
  .object({
    branchId: uuidSchema.optional(),
    academicYearId: uuidSchema.optional(),
    isActive: z.enum(['true', 'false']).optional(),
    page: z.coerce.number().int().min(1).optional(),
    pageSize: z.coerce.number().int().min(1).max(100).optional(),
  })
  .strict();

export const studentAssignmentListQuerySchema = z
  .object({
    branchId: uuidSchema.optional(),
    studentId: uuidSchema.optional(),
    page: z.coerce.number().int().min(1).optional(),
    pageSize: z.coerce.number().int().min(1).max(100).optional(),
  })
  .strict();
