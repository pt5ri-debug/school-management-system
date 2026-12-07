import { z } from 'zod';
import { iso4217CurrencyCodeSchema, uuidSchema } from '@sms/validation';
import {
  LIBRARY_BORROWER_STATUSES,
  LIBRARY_BORROWER_TYPES,
  LIBRARY_CHARGE_TYPES,
  LIBRARY_COPY_CONDITIONS,
  LIBRARY_COPY_STATUSES,
  LIBRARY_INCIDENT_TYPES,
  LIBRARY_REPORT_TYPES,
} from './constants';

const optionalText = z.string().trim().max(4000).nullable().optional();
const codeSchema = z
  .string()
  .trim()
  .min(2)
  .max(40)
  .regex(/^[A-Z0-9_-]+$/, 'Code must use uppercase letters, numbers, dashes, or underscores');
const isbnSchema = z
  .string()
  .trim()
  .regex(/^[0-9Xx-]{10,17}$/, 'ISBN must contain 10 or 13 digits')
  .nullable()
  .optional();
const dateSchema = z.coerce.date();
const moneyMinorSchema = z.number().int().min(0).max(9_000_000_000_000);
const positiveMoneyMinorSchema = z.number().int().min(1).max(9_000_000_000_000);

export const librarySettingsSchema = z
  .object({
    branchId: uuidSchema,
    code: codeSchema,
    nameEn: z.string().trim().min(2).max(160),
    nameAr: z.string().trim().min(2).max(160),
    locationEn: optionalText,
    locationAr: optionalText,
    maxBorrowingLimit: z.number().int().min(1).max(100),
    defaultLoanDays: z.number().int().min(1).max(365),
    maxRenewals: z.number().int().min(0).max(100),
    renewalDays: z.number().int().min(1).max(365),
    allowReservations: z.boolean(),
    reservationHoldDays: z.number().int().min(0).max(365),
    maxActiveReservations: z.number().int().min(0).max(100),
    allowStudents: z.boolean(),
    allowStaff: z.boolean(),
    allowOther: z.boolean(),
    requireActiveEnrollment: z.boolean(),
    blockOnOverdue: z.boolean(),
    blockOnLost: z.boolean(),
    blockOnOpenIncident: z.boolean(),
    overdueGraceDays: z.number().int().min(0).max(365),
    overdueFinePerDayMinor: moneyMinorSchema,
    lostChargeMinor: moneyMinorSchema.nullable().optional(),
    damagedChargeMinor: moneyMinorSchema.nullable().optional(),
    replacementChargeMinor: moneyMinorSchema.nullable().optional(),
    autoChargeOverdue: z.boolean(),
    autoChargeLost: z.boolean(),
    autoChargeDamaged: z.boolean(),
    requireChargeApproval: z.boolean(),
    chargeCurrencyCode: iso4217CurrencyCodeSchema.nullable().optional(),
    notes: optionalText,
    openingDays: z.string().trim().max(100).optional(),
    opensAt: z.string().trim().max(10).optional(),
    closesAt: z.string().trim().max(10).optional(),
  })
  .strict();

export const librarySettingsUpdateSchema = librarySettingsSchema.partial().extend({
  id: uuidSchema,
});

export const catalogTitleSchema = z
  .object({
    isbn: isbnSchema,
    titleEn: z.string().trim().min(1).max(300),
    titleAr: z.string().trim().min(1).max(300),
    subtitleEn: optionalText,
    subtitleAr: optionalText,
    publicationYear: z.number().int().min(1000).max(2200).nullable().optional(),
    edition: optionalText,
    languageCode: z.string().trim().max(20).nullable().optional(),
    descriptionEn: optionalText,
    descriptionAr: optionalText,
    classificationCode: optionalText,
    shelfLocation: optionalText,
    acquisitionDate: dateSchema.nullable().optional(),
    acquisitionSource: optionalText,
    acquisitionCostMinor: moneyMinorSchema.nullable().optional(),
    currencyCode: iso4217CurrencyCodeSchema.nullable().optional(),
    notes: optionalText,
    authorsText: z.string().trim().max(2000).optional(),
    publishersText: z.string().trim().max(2000).optional(),
    categoriesText: z.string().trim().max(2000).optional(),
    keywordsText: z.string().trim().max(2000).optional(),
  })
  .strict();

export const catalogTitleUpdateSchema = catalogTitleSchema.partial().extend({
  id: uuidSchema,
});

export const copySchema = z
  .object({
    branchId: uuidSchema,
    libraryId: uuidSchema,
    titleId: uuidSchema,
    copyNumber: z.string().trim().max(60).optional(),
    barcode: z.string().trim().max(120).optional(),
    shelfLocation: optionalText,
    acquisitionDate: dateSchema.nullable().optional(),
    acquisitionSource: optionalText,
    acquisitionCostMinor: moneyMinorSchema.nullable().optional(),
    currencyCode: iso4217CurrencyCodeSchema.nullable().optional(),
    status: z.enum(LIBRARY_COPY_STATUSES).optional(),
    condition: z.enum(LIBRARY_COPY_CONDITIONS).optional(),
    notes: optionalText,
  })
  .strict();

export const copyStatusSchema = z
  .object({
    status: z.enum(LIBRARY_COPY_STATUSES),
    condition: z.enum(LIBRARY_COPY_CONDITIONS).optional(),
    reason: z.string().trim().min(3).max(2000),
  })
  .strict();

export const borrowerSchema = z
  .object({
    branchId: uuidSchema,
    libraryId: uuidSchema,
    borrowerType: z.enum(LIBRARY_BORROWER_TYPES),
    studentId: uuidSchema.nullable().optional(),
    userId: uuidSchema.nullable().optional(),
    notes: optionalText,
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.borrowerType === 'STUDENT' && !value.studentId) {
      ctx.addIssue({ code: 'custom', message: 'A student is required', path: ['studentId'] });
    }
    if (value.borrowerType !== 'STUDENT' && !value.userId) {
      ctx.addIssue({ code: 'custom', message: 'A staff user is required', path: ['userId'] });
    }
  });

export const borrowerStatusSchema = z
  .object({
    status: z.enum(LIBRARY_BORROWER_STATUSES),
    reason: z.string().trim().min(3).max(2000),
  })
  .strict();

export const checkoutSchema = z
  .object({
    branchId: uuidSchema,
    libraryId: uuidSchema,
    borrowerId: uuidSchema,
    copyId: uuidSchema.optional(),
    barcode: z.string().trim().max(120).optional(),
    dueAt: dateSchema.nullable().optional(),
    notes: optionalText,
  })
  .strict()
  .superRefine((value, ctx) => {
    if (!value.copyId && !value.barcode) {
      ctx.addIssue({ code: 'custom', message: 'A copy or barcode is required', path: ['copyId'] });
    }
  });

export const returnSchema = z
  .object({
    loanId: uuidSchema,
    returnedAt: dateSchema.nullable().optional(),
    condition: z.enum(LIBRARY_COPY_CONDITIONS),
    damagedComponents: optionalText,
    notes: optionalText,
  })
  .strict();

export const renewSchema = z
  .object({
    loanId: uuidSchema,
    notes: optionalText,
  })
  .strict();

export const reservationSchema = z
  .object({
    branchId: uuidSchema,
    libraryId: uuidSchema,
    titleId: uuidSchema,
    borrowerId: uuidSchema,
    notes: optionalText,
  })
  .strict();

export const reservationActionSchema = z
  .object({
    action: z.enum(['CANCEL', 'FULFILL']),
    reason: z.string().trim().max(2000).optional(),
  })
  .strict();

export const incidentSchema = z
  .object({
    branchId: uuidSchema,
    libraryId: uuidSchema,
    copyId: uuidSchema,
    borrowerId: uuidSchema.nullable().optional(),
    loanId: uuidSchema.nullable().optional(),
    type: z.enum(LIBRARY_INCIDENT_TYPES),
    description: z.string().trim().min(3).max(4000),
    createCharge: z.boolean().optional(),
    chargeAmountMinor: positiveMoneyMinorSchema.optional(),
    currencyCode: iso4217CurrencyCodeSchema.optional(),
  })
  .strict();

export const incidentActionSchema = z
  .object({
    action: z.enum(['INVESTIGATE', 'RESOLVE', 'WAIVE']),
    resolution: z.string().trim().min(3).max(4000),
    withdrawCopy: z.boolean().optional(),
    restoreCopy: z.boolean().optional(),
    chargeAmountMinor: positiveMoneyMinorSchema.optional(),
    chargeType: z.enum(LIBRARY_CHARGE_TYPES).optional(),
    currencyCode: iso4217CurrencyCodeSchema.optional(),
  })
  .strict();

export const chargeSchema = z
  .object({
    branchId: uuidSchema,
    libraryId: uuidSchema,
    borrowerId: uuidSchema,
    incidentId: uuidSchema.nullable().optional(),
    loanId: uuidSchema.nullable().optional(),
    type: z.enum(LIBRARY_CHARGE_TYPES),
    amountMinor: positiveMoneyMinorSchema,
    currencyCode: iso4217CurrencyCodeSchema,
    notes: optionalText,
  })
  .strict();

export const chargeActionSchema = z
  .object({
    action: z.enum(['APPROVE', 'REJECT', 'DEFER']),
    reason: z.string().trim().max(2000).optional(),
  })
  .strict();

export const libraryListQuerySchema = z
  .object({
    branchId: uuidSchema.optional(),
    libraryId: uuidSchema.optional(),
    q: z.string().trim().max(200).optional(),
    status: z.string().trim().max(40).optional(),
    type: z.string().trim().max(40).optional(),
    borrowerType: z.string().trim().max(40).optional(),
    overdue: z.enum(['true', 'false']).optional(),
    categoryId: uuidSchema.optional(),
    borrowerId: uuidSchema.optional(),
    titleId: uuidSchema.optional(),
    studentId: uuidSchema.optional(),
    from: z.string().trim().max(40).optional(),
    to: z.string().trim().max(40).optional(),
    page: z.coerce.number().int().min(1).optional(),
    pageSize: z.coerce.number().int().min(1).max(100).optional(),
  })
  .strict();

export const reportQuerySchema = z
  .object({
    type: z.enum(LIBRARY_REPORT_TYPES).default('CATALOG'),
    branchId: uuidSchema.optional(),
    libraryId: uuidSchema.optional(),
    categoryId: uuidSchema.optional(),
    borrowerId: uuidSchema.optional(),
    studentId: uuidSchema.optional(),
    status: z.string().trim().max(40).optional(),
    from: z.string().trim().max(40).optional(),
    to: z.string().trim().max(40).optional(),
    page: z.coerce.number().int().min(1).optional(),
    pageSize: z.coerce.number().int().min(1).max(200).optional(),
  })
  .strict();

export type LibrarySettingsInput = z.infer<typeof librarySettingsSchema>;
export type CatalogTitleInput = z.infer<typeof catalogTitleSchema>;
export type CopyInput = z.infer<typeof copySchema>;
export type BorrowerInput = z.infer<typeof borrowerSchema>;
export type CheckoutInput = z.infer<typeof checkoutSchema>;
export type ReturnInput = z.infer<typeof returnSchema>;
export type RenewInput = z.infer<typeof renewSchema>;
export type ReservationInput = z.infer<typeof reservationSchema>;
export type IncidentInput = z.infer<typeof incidentSchema>;
export type ChargeInput = z.infer<typeof chargeSchema>;
export type ReportQueryInput = z.infer<typeof reportQuerySchema>;
