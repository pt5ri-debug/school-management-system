import { z } from 'zod';

const optionalDate = z
  .string()
  .trim()
  .datetime({ offset: true })
  .optional()
  .or(z.string().trim().date().optional())
  .transform((value) => (value ? new Date(value) : undefined));

export const monitoringConfigurationSchema = z
  .object({
    warningCpuPercent: z.coerce.number().int().min(1).max(100),
    criticalCpuPercent: z.coerce.number().int().min(1).max(100),
    warningMemoryPercent: z.coerce.number().int().min(1).max(100),
    criticalMemoryPercent: z.coerce.number().int().min(1).max(100),
    warningDiskFreePercent: z.coerce.number().int().min(1).max(100),
    criticalDiskFreePercent: z.coerce.number().int().min(1).max(100),
    slowRequestMs: z.coerce.number().int().min(50).max(60000),
    refreshSeconds: z.coerce.number().int().min(15).max(3600),
    errorRetentionDays: z.coerce.number().int().min(1).max(3650),
    auditRetentionDays: z.coerce.number().int().min(30).max(36500),
    alertCooldownMinutes: z.coerce.number().int().min(1).max(1440),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.warningCpuPercent > value.criticalCpuPercent) {
      ctx.addIssue({
        code: 'custom',
        path: ['warningCpuPercent'],
        message: 'Warning must not exceed critical',
      });
    }
    if (value.warningMemoryPercent > value.criticalMemoryPercent) {
      ctx.addIssue({
        code: 'custom',
        path: ['warningMemoryPercent'],
        message: 'Warning must not exceed critical',
      });
    }
    if (value.criticalDiskFreePercent > value.warningDiskFreePercent) {
      ctx.addIssue({
        code: 'custom',
        path: ['criticalDiskFreePercent'],
        message: 'Critical must not exceed warning',
      });
    }
  });

export const auditSearchSchema = z
  .object({
    search: z.string().trim().max(160).optional(),
    actorId: z.string().trim().max(64).optional(),
    action: z.string().trim().max(120).optional(),
    category: z.string().trim().max(80).optional(),
    entityType: z.string().trim().max(80).optional(),
    entityId: z.string().trim().max(80).optional(),
    branchId: z.string().uuid().optional(),
    severity: z.enum(['DEBUG', 'INFO', 'WARN', 'ERROR', 'FATAL']).optional(),
    outcome: z.enum(['SUCCESS', 'FAILURE', 'DENIED', 'PARTIAL']).optional(),
    correlationId: z.string().trim().max(80).optional(),
    from: optionalDate,
    to: optionalDate,
    page: z.coerce.number().int().min(1).max(100000).optional(),
    pageSize: z.coerce.number().int().min(1).max(100).optional(),
  })
  .strict();

export const errorSearchSchema = z
  .object({
    search: z.string().trim().max(160).optional(),
    severity: z.enum(['DEBUG', 'INFO', 'WARN', 'ERROR', 'FATAL']).optional(),
    component: z.string().trim().max(80).optional(),
    category: z.string().trim().max(80).optional(),
    correlationId: z.string().trim().max(80).optional(),
    from: optionalDate,
    to: optionalDate,
    page: z.coerce.number().int().min(1).max(100000).optional(),
    pageSize: z.coerce.number().int().min(1).max(100).optional(),
  })
  .strict();

export const performanceQuerySchema = z
  .object({
    hours: z.coerce.number().int().min(1).max(720).optional(),
    metric: z.string().trim().max(80).optional(),
    operation: z.string().trim().max(120).optional(),
  })
  .strict();

export const maintenanceEnableSchema = z
  .object({
    reason: z.string().trim().min(3).max(500),
    expectedEndAt: optionalDate,
  })
  .strict();

export const maintenanceDisableSchema = z
  .object({
    reason: z.string().trim().min(3).max(500).optional(),
  })
  .strict();

export const alertActionSchema = z
  .object({
    status: z.enum(['ACKNOWLEDGED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']).optional(),
    resolution: z.string().trim().max(1000).optional(),
  })
  .strict();
