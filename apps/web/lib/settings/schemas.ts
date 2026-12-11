import { z } from 'zod';
import { isLocale, LOCALES } from '@sms/i18n';
import {
  CALENDARS,
  DATE_FORMATS,
  LANDING_PAGES,
  NUMBER_FORMATS,
  PAPER_SIZES,
  PRINT_ORIENTATIONS,
  REFERENCE_SCOPES,
  TABLE_DENSITIES,
  THEMES,
  TIME_FORMATS,
} from './constants';

const optionalText = (max: number) =>
  z
    .union([z.string().trim().max(max), z.null()])
    .optional()
    .transform((value) => (value === '' ? null : value));

const requiredText = (max: number) => z.string().trim().min(1).max(max);
const optionalEmail = z
  .union([z.string().trim().email().max(254), z.literal(''), z.null()])
  .optional()
  .transform((value) => (value === '' ? null : value));
const optionalWebsite = z
  .union([z.string().trim().url().max(300), z.literal(''), z.null()])
  .optional()
  .transform((value) => (value === '' ? null : value));
const localeSchema = z.enum(LOCALES);
const timeSchema = z
  .union([z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:mm'), z.literal(''), z.null()])
  .optional()
  .transform((value) => (value === '' ? null : value));

export const organizationProfileSchema = z
  .object({
    nameEn: requiredText(200).optional(),
    nameAr: requiredText(200).optional(),
    shortNameEn: optionalText(120),
    shortNameAr: optionalText(120),
    sloganEn: optionalText(300),
    sloganAr: optionalText(300),
    legalNameEn: optionalText(200),
    legalNameAr: optionalText(200),
    registrationNumber: optionalText(120),
    phone: optionalText(40),
    email: optionalEmail,
    website: optionalWebsite,
    addressEn: optionalText(500),
    addressAr: optionalText(500),
  })
  .strict();

export const localizationSettingsSchema = z
  .object({
    defaultLocale: localeSchema.optional(),
    supportedLocales: z.array(localeSchema).min(1).max(2).optional(),
    documentLanguage: localeSchema.optional(),
  })
  .strict();

export const regionalSettingsSchema = z
  .object({
    timeZone: z.string().trim().min(1).max(80).optional(),
    dateFormat: z.enum(DATE_FORMATS).optional(),
    timeFormat: z.enum(TIME_FORMATS).optional(),
    calendar: z.enum(CALENDARS).optional(),
    numberFormat: z.enum(NUMBER_FORMATS).optional(),
    weekStartsOn: z.number().int().min(0).max(6).optional(),
  })
  .strict();

export const brandingSettingsSchema = z
  .object({
    nameEn: requiredText(200).optional(),
    nameAr: requiredText(200).optional(),
    shortNameEn: optionalText(120),
    shortNameAr: optionalText(120),
    sloganEn: optionalText(300),
    sloganAr: optionalText(300),
    theme: z.enum(THEMES).optional(),
    loginMessageEn: optionalText(500),
    loginMessageAr: optionalText(500),
  })
  .strict();

export const printingSettingsSchema = z
  .object({
    printPaperSize: z.enum(PAPER_SIZES).optional(),
    printOrientation: z.enum(PRINT_ORIENTATIONS).optional(),
    printMarginMm: z.number().int().min(5).max(50).optional(),
    printHeaderEn: optionalText(500),
    printHeaderAr: optionalText(500),
    printFooterEn: optionalText(500),
    printFooterAr: optionalText(500),
    printShowPageNumbers: z.boolean().optional(),
  })
  .strict();

export const branchSettingsSchema = z
  .object({
    nameEn: requiredText(200).optional(),
    nameAr: requiredText(200).optional(),
    phone: optionalText(40),
    email: optionalEmail,
    addressEn: optionalText(500),
    addressAr: optionalText(500),
    defaultLocale: z.union([z.enum(LOCALES), z.null()]).optional(),
    workingDays: z.array(z.number().int().min(0).max(6)).max(7).optional(),
    opensAt: timeSchema,
    closesAt: timeSchema,
    dateFormat: z.union([z.enum(DATE_FORMATS), z.null()]).optional(),
    printHeaderEn: optionalText(500),
    printHeaderAr: optionalText(500),
    printFooterEn: optionalText(500),
    printFooterAr: optionalText(500),
    documentNumberPrefix: optionalText(20),
  })
  .strict();

export const numberingSchemeSchema = z
  .object({
    code: z
      .string()
      .trim()
      .regex(/^[A-Z][A-Z0-9_]{1,31}$/, 'Use an uppercase stable code'),
    nameEn: requiredText(120),
    nameAr: requiredText(120),
    entityType: z
      .string()
      .trim()
      .regex(/^[A-Z][A-Z0-9_]{1,63}$/, 'Use an uppercase entity code'),
    branchId: z.union([z.string().uuid(), z.null()]).optional(),
    prefix: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9_-]{0,16}$/, 'Use letters, numbers, underscore, or hyphen')
      .optional(),
    includeBranchCode: z.boolean().optional(),
    includeAcademicYear: z.boolean().optional(),
    separator: z.string().trim().max(4).optional(),
    minWidth: z.number().int().min(1).max(12).optional(),
    resetPolicy: z.enum(['NEVER', 'YEARLY', 'MONTHLY']).optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export const numberingAllocationSchema = z
  .object({
    branchId: z.union([z.string().uuid(), z.null()]).optional(),
    entityId: optionalText(100),
    at: z.string().datetime().optional(),
  })
  .strict();

export const referenceCategorySchema = z
  .object({
    code: z
      .string()
      .trim()
      .regex(/^[A-Z][A-Z0-9_]{1,63}$/, 'Use an uppercase stable code'),
    nameEn: requiredText(120),
    nameAr: requiredText(120),
    descriptionEn: optionalText(500),
    descriptionAr: optionalText(500),
    branchId: z.union([z.string().uuid(), z.null()]).optional(),
    scope: z.enum(REFERENCE_SCOPES).optional(),
    displayOrder: z.number().int().min(0).max(10000).optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export const referenceValueSchema = z
  .object({
    categoryId: z.string().uuid(),
    code: z
      .string()
      .trim()
      .regex(/^[A-Z][A-Z0-9_]{1,63}$/, 'Use an uppercase stable code'),
    labelEn: requiredText(160),
    labelAr: requiredText(160),
    descriptionEn: optionalText(500),
    descriptionAr: optionalText(500),
    displayOrder: z.number().int().min(0).max(10000).optional(),
    isActive: z.boolean().optional(),
    effectiveFrom: z.union([z.string().date(), z.null()]).optional(),
    effectiveTo: z.union([z.string().date(), z.null()]).optional(),
  })
  .strict();

export const localizationEntrySchema = z
  .object({
    namespace: z.enum(['business', 'report', 'certificate', 'document']),
    key: z
      .string()
      .trim()
      .regex(/^[A-Za-z][A-Za-z0-9_.-]{1,119}$/, 'Use a stable label key'),
    locale: localeSchema,
    value: z.string().trim().min(1).max(2000),
  })
  .strict();

export const userPreferenceSchema = z
  .object({
    preferredLocale: z.union([z.enum(LOCALES), z.null()]).optional(),
    landingPage: z.union([z.enum(LANDING_PAGES), z.null()]).optional(),
    dateFormat: z.union([z.enum(DATE_FORMATS), z.null()]).optional(),
    timeFormat: z.union([z.enum(TIME_FORMATS), z.null()]).optional(),
    tableDensity: z.enum(TABLE_DENSITIES).optional(),
    theme: z.enum(THEMES).optional(),
    reportFilters: z.record(z.string(), z.unknown()).optional(),
  })
  .strict();

export const restoreConfigurationSchema = z
  .object({
    reason: z.string().trim().min(3).max(500),
  })
  .strict();

export const translationSearchSchema = z
  .object({
    namespace: z.enum(['business', 'report', 'certificate', 'document']).optional(),
    locale: localeSchema.optional(),
    search: z.string().trim().max(120).optional(),
  })
  .strict();

export function assertValidTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

export function isValidLocale(value: unknown): value is (typeof LOCALES)[number] {
  return isLocale(value);
}
