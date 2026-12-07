import { z } from 'zod';
import { iso4217CurrencyCodeSchema, uuidSchema } from '@sms/validation';
import {
  PAYROLL_ADJUSTMENT_TYPES,
  PAYROLL_CALCULATION_METHODS,
  PAYROLL_COMPONENT_TYPES,
  PAYROLL_FREQUENCIES,
  PAYROLL_REPORT_TYPES,
  PAYROLL_ROUNDING_MODES,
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
const decimalSchema = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .regex(/^\d+(?:\.\d+)?$/, 'Amount must be a positive plain decimal string');
const dateSchema = z.coerce.date();
const periodKeySchema = z
  .string()
  .trim()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Period must be YYYY-MM');
const idempotencyKeySchema = z.string().trim().min(8).max(120);

export const payrollSettingsUpdateSchema = z
  .object({
    branchId: uuidSchema,
    defaultCurrencyCode: iso4217CurrencyCodeSchema,
    payrollFrequency: z.enum(PAYROLL_FREQUENCIES).optional(),
    payrollPrefix: prefixSchema.optional(),
    payslipPrefix: prefixSchema.optional(),
    paymentPrefix: prefixSchema.optional(),
    workingDaysPerMonth: z.number().int().min(1).max(31).optional(),
    workingHoursPerDay: z.number().int().min(1).max(24).optional(),
    roundingMode: z.enum(PAYROLL_ROUNDING_MODES).optional(),
    cutoffDay: z.number().int().min(1).max(31).optional(),
    requireSeparateApprover: z.boolean().optional(),
    allowReopen: z.boolean().optional(),
    deductUnpaidLeave: z.boolean().optional(),
    unpaidLeaveDeductionBasisPoints: z.number().int().min(0).max(100000).optional(),
    deductAbsence: z.boolean().optional(),
    absenceDeductionBasisPoints: z.number().int().min(0).max(100000).optional(),
    deductLateMinutes: z.boolean().optional(),
    lateDeductionPerMinuteMinor: z.number().int().min(0).max(9_000_000_000_000).optional(),
    deductEarlyDeparture: z.boolean().optional(),
    earlyDeductionPerMinuteMinor: z.number().int().min(0).max(9_000_000_000_000).optional(),
    overtimeEnabled: z.boolean().optional(),
    overtimeRateBasisPoints: z.number().int().min(0).max(100000).optional(),
    notes: optionalText,
  })
  .strict();

export const payrollComponentSchema = z
  .object({
    code: codeSchema,
    nameEn: z.string().trim().min(2).max(120),
    nameAr: z.string().trim().min(2).max(120),
    componentType: z.enum(PAYROLL_COMPONENT_TYPES),
    calculationMethod: z.enum(PAYROLL_CALCULATION_METHODS),
    isTaxable: z.boolean().optional(),
    statutoryClassification: z.string().trim().max(120).nullable().optional(),
    requiresApproval: z.boolean().optional(),
    isActive: z.boolean().optional(),
    sortOrder: z.number().int().min(0).max(9999).optional(),
  })
  .strict();

export const payrollComponentUpdateSchema = payrollComponentSchema.partial().extend({
  id: uuidSchema,
});

const structureComponentSchema = z
  .object({
    componentId: uuidSchema,
    calculationMethod: z.enum(PAYROLL_CALCULATION_METHODS),
    amount: decimalSchema.nullable().optional(),
    rateBasisPoints: z.number().int().min(0).max(100000).nullable().optional(),
    sortOrder: z.number().int().min(0).max(9999).optional(),
  })
  .strict();

export const salaryStructureSchema = z
  .object({
    code: codeSchema,
    nameEn: z.string().trim().min(2).max(120),
    nameAr: z.string().trim().min(2).max(120),
    currencyCode: iso4217CurrencyCodeSchema,
    effectiveFrom: dateSchema,
    effectiveTo: dateSchema.nullable().optional(),
    status: z.enum(['DRAFT', 'ACTIVE', 'INACTIVE']).optional(),
    notes: optionalText,
    components: z.array(structureComponentSchema).max(100).optional(),
  })
  .strict();

export const salaryStructureUpdateSchema = salaryStructureSchema
  .partial()
  .extend({ id: uuidSchema })
  .strict();

const salaryComponentSchema = z
  .object({
    componentId: uuidSchema.nullable().optional(),
    code: codeSchema,
    nameEn: z.string().trim().min(2).max(120),
    nameAr: z.string().trim().min(2).max(120),
    componentType: z.enum(PAYROLL_COMPONENT_TYPES),
    calculationMethod: z.enum(PAYROLL_CALCULATION_METHODS),
    amount: decimalSchema.nullable().optional(),
    rateBasisPoints: z.number().int().min(0).max(100000).nullable().optional(),
    sortOrder: z.number().int().min(0).max(9999).optional(),
  })
  .strict();

export const employeeSalarySchema = z
  .object({
    employeeId: uuidSchema,
    structureId: uuidSchema.nullable().optional(),
    currencyCode: iso4217CurrencyCodeSchema,
    basicSalary: decimalSchema,
    effectiveFrom: dateSchema,
    effectiveTo: dateSchema.nullable().optional(),
    reason: reasonSchema,
    closePrevious: z.boolean().optional(),
    components: z.array(salaryComponentSchema).max(100).optional(),
  })
  .strict();

export const employeeSalaryActionSchema = z
  .object({
    action: z.enum(['SUSPEND', 'RESUME', 'END']),
    reason: reasonSchema,
    effectiveDate: dateSchema.optional(),
  })
  .strict();

export const payrollPeriodCreateSchema = z
  .object({
    branchId: uuidSchema,
    periodKey: periodKeySchema,
    paymentDate: dateSchema,
    cutoffDate: dateSchema.nullable().optional(),
    currencyCode: iso4217CurrencyCodeSchema.optional(),
    code: z.string().trim().min(2).max(60).optional(),
    notes: optionalText,
  })
  .strict();

export const payrollPeriodActionSchema = z
  .object({
    action: z.enum(['GENERATE', 'SUBMIT', 'APPROVE', 'RETURN', 'FINALIZE', 'REOPEN', 'CANCEL']),
    reason: z.string().trim().min(3).max(2000).optional(),
  })
  .strict();

export const payrollAdjustmentCreateSchema = z
  .object({
    periodId: uuidSchema,
    employeeId: uuidSchema,
    componentId: uuidSchema.nullable().optional(),
    adjustmentType: z.enum(PAYROLL_ADJUSTMENT_TYPES),
    amount: decimalSchema,
    currencyCode: iso4217CurrencyCodeSchema.optional(),
    reason: reasonSchema,
    attachmentId: uuidSchema.nullable().optional(),
    idempotencyKey: idempotencyKeySchema,
    submit: z.boolean().optional(),
  })
  .strict();

export const payrollAdjustmentActionSchema = z
  .object({
    action: z.enum(['SUBMIT', 'APPROVE', 'REJECT', 'CANCEL']),
    reason: z.string().trim().min(3).max(2000).optional(),
  })
  .strict();

export const payslipActionSchema = z
  .object({
    action: z.enum(['REPRINT', 'CANCEL']),
    reason: z.string().trim().min(3).max(2000).optional(),
  })
  .strict();

export const payrollPaymentBatchSchema = z
  .object({
    periodId: uuidSchema,
    paymentDate: dateSchema,
    paymentMethodId: uuidSchema,
    idempotencyKey: idempotencyKeySchema,
    notes: optionalText,
  })
  .strict();

export const payrollPaymentBatchActionSchema = z
  .object({
    action: z.enum(['CANCEL']),
    reason: reasonSchema,
  })
  .strict();

export const payrollListQuerySchema = z
  .object({
    branchId: uuidSchema.optional(),
    employeeId: uuidSchema.optional(),
    periodId: uuidSchema.optional(),
    status: z.string().trim().max(40).optional(),
    departmentId: uuidSchema.optional(),
    search: z.string().trim().max(120).optional(),
    page: z.coerce.number().int().min(1).optional(),
    pageSize: z.coerce.number().int().min(1).max(100).optional(),
  })
  .strict();

export const payrollReportQuerySchema = z
  .object({
    report: z.enum(PAYROLL_REPORT_TYPES),
    branchId: uuidSchema.optional(),
    departmentId: uuidSchema.optional(),
    employeeId: uuidSchema.optional(),
    periodId: uuidSchema.optional(),
    status: z.string().trim().max(40).optional(),
    paymentStatus: z.string().trim().max(40).optional(),
    from: z.string().trim().max(20).optional(),
    to: z.string().trim().max(20).optional(),
    format: z.enum(['json', 'csv']).optional(),
  })
  .strict();
