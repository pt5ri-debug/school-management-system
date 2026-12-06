import { z } from 'zod';
import { sqliteConnectionStringSchema } from '@sms/validation';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: sqliteConnectionStringSchema.default('file:../../SchoolData/database/school.db'),
  UPLOAD_DIR: z.string().min(1).default('../../SchoolData/documents'),
  MAX_UPLOAD_BYTES: z.coerce
    .number()
    .int()
    .min(1024)
    .max(100 * 1024 * 1024)
    .default(10 * 1024 * 1024),
  BACKUP_DIR: z.string().min(1).default('../../SchoolData/backups'),
  BACKUP_RETENTION_DAYS: z.coerce.number().int().min(1).max(3650).default(14),
});

export type AppEnvironment = z.infer<typeof envSchema>;

export function validateEnvironment(raw: Record<string, unknown>): AppEnvironment {
  const result = envSchema.safeParse(raw);
  if (!result.success) {
    const keys = [
      ...new Set(result.error.issues.map((issue) => issue.path.join('.') || 'environment')),
    ];
    throw new Error(`Invalid environment configuration: ${keys.join(', ')}`);
  }
  return result.data;
}

export function getEnvironment(): AppEnvironment {
  return validateEnvironment(process.env);
}
