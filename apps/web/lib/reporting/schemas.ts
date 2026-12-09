import { z } from 'zod';
import { REPORTING_CATEGORIES, REPORTING_FORMATS, REPORTING_FREQUENCIES } from './constants';

const uuid = z.string().uuid();
const optionalText = z.string().trim().max(500).optional();
const dateText = z.string().trim().max(40).optional();
const filterValue = z.union([z.string().max(200), z.number(), z.boolean(), z.null()]);

export const reportingScopeSchema = z
  .object({
    branchId: uuid.optional(),
    from: dateText,
    to: dateText,
    academicYearId: uuid.optional(),
    termId: uuid.optional(),
    defaultRangeDays: z.coerce.number().int().min(1).max(730).optional(),
  })
  .strict();

export const reportRunSchema = reportingScopeSchema
  .extend({
    reportKey: z.string().trim().min(2).max(80),
    page: z.coerce.number().int().min(1).optional(),
    pageSize: z.coerce.number().int().min(1).max(100).optional(),
    filters: z.record(z.string(), filterValue).optional(),
  })
  .strict();

export const customReportSchema = z
  .object({
    dataSource: z.string().trim().min(2).max(60),
    columns: z.array(z.string().trim().min(1).max(60)).min(1).max(30),
    filters: z.record(z.string(), filterValue).optional(),
    groupBy: z.string().trim().max(60).optional(),
    aggregations: z
      .array(
        z.object({
          field: z.string().trim().min(1).max(60),
          operation: z.enum(['COUNT', 'SUM', 'AVG', 'MIN', 'MAX']),
        }),
      )
      .max(5)
      .optional(),
    sortBy: z.string().trim().max(60).optional(),
    sortDirection: z.enum(['asc', 'desc']).optional(),
    page: z.coerce.number().int().min(1).optional(),
    pageSize: z.coerce.number().int().min(1).max(100).optional(),
    branchId: uuid.optional(),
    from: dateText,
    to: dateText,
  })
  .strict();

export const savedReportSchema = z
  .object({
    nameEn: z.string().trim().min(2).max(120),
    nameAr: z.string().trim().min(2).max(120),
    descriptionEn: optionalText,
    descriptionAr: optionalText,
    category: z.enum(REPORTING_CATEGORIES),
    dataSource: z.string().trim().min(2).max(60),
    columns: z.array(z.string().trim().min(1).max(60)).min(1).max(30),
    filters: z.record(z.string(), filterValue).optional(),
    groupBy: z.string().trim().max(60).optional(),
    aggregations: z
      .array(
        z.object({
          field: z.string().trim().min(1).max(60),
          operation: z.enum(['COUNT', 'SUM', 'AVG', 'MIN', 'MAX']),
        }),
      )
      .max(5)
      .optional(),
    sortBy: z.string().trim().max(60).optional(),
    sortDirection: z.enum(['asc', 'desc']).optional(),
    isShared: z.boolean().optional(),
    sharedRoleCodes: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
  })
  .strict();

export const dashboardPreferenceSchema = z
  .object({
    visibleKpis: z.array(z.string().trim().min(1).max(80)).max(60).optional(),
    widgetOrder: z.array(z.string().trim().min(1).max(80)).max(60).optional(),
    defaultBranchId: uuid.nullable().optional(),
    defaultRangeDays: z.coerce.number().int().min(1).max(730).optional(),
  })
  .strict();

export const scheduleSchema = z
  .object({
    nameEn: z.string().trim().min(2).max(120),
    nameAr: z.string().trim().min(2).max(120),
    reportKey: z.string().trim().min(2).max(80),
    savedReportId: uuid.optional(),
    branchId: uuid.optional(),
    frequency: z.enum(REPORTING_FREQUENCIES),
    format: z.enum(REPORTING_FORMATS),
    filters: z.record(z.string(), filterValue).optional(),
    nextRunAt: z.string().datetime({ offset: true }).or(z.string().datetime()),
    isActive: z.boolean().optional(),
  })
  .strict();

export const scheduleUpdateSchema = scheduleSchema.partial().strict();

export const exportSchema = reportRunSchema
  .extend({
    format: z.enum(REPORTING_FORMATS),
  })
  .strict();

export const savedReportRunSchema = z
  .object({
    branchId: uuid.optional(),
    from: dateText,
    to: dateText,
    page: z.coerce.number().int().min(1).optional(),
    pageSize: z.coerce.number().int().min(1).max(100).optional(),
  })
  .strict();

export const dataQualityQuerySchema = reportingScopeSchema;

export const runQuerySchema = z
  .object({
    status: z.enum(['RUNNING', 'SUCCESS', 'FAILED']).optional(),
    reportKey: z.string().trim().max(80).optional(),
    page: z.coerce.number().int().min(1).optional(),
    pageSize: z.coerce.number().int().min(1).max(100).optional(),
  })
  .strict();
