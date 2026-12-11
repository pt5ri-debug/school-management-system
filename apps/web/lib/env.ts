import { z } from 'zod';
import { sqliteConnectionStringSchema } from '@sms/validation';

function optionalString(value: unknown): unknown {
  return typeof value === 'string' && value.trim() === '' ? undefined : value;
}

const booleanFromEnv = z.preprocess((value) => {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    if (value.toLowerCase() === 'true') return true;
    if (value.toLowerCase() === 'false') return false;
  }
  return value;
}, z.boolean());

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
  MAX_LOGO_BYTES: z.coerce
    .number()
    .int()
    .min(64 * 1024)
    .max(10 * 1024 * 1024)
    .default(2 * 1024 * 1024),
  BACKUP_DIR: z.string().min(1).default('../../SchoolData/backups'),
  LOG_DIR: z.string().min(1).default('../../SchoolData/logs'),
  BACKUP_RETENTION_DAYS: z.coerce.number().int().min(1).max(3650).default(14),
  APP_ORIGIN: z.preprocess(
    optionalString,
    z
      .string()
      .url()
      .refine((value) => value.startsWith('http://') || value.startsWith('https://'), {
        message: 'APP_ORIGIN must be an HTTP or HTTPS URL',
      })
      .optional(),
  ),
  SESSION_COOKIE_SECURE: booleanFromEnv.default(false),
  SESSION_IDLE_MINUTES: z.coerce.number().int().min(5).max(1440).default(30),
  SESSION_ABSOLUTE_HOURS: z.coerce.number().int().min(1).max(168).default(12),
  LOGIN_MAX_ATTEMPTS: z.coerce.number().int().min(3).max(20).default(5),
  LOGIN_LOCK_MINUTES: z.coerce.number().int().min(1).max(1440).default(15),
  PASSWORD_MIN_LENGTH: z.coerce.number().int().min(8).max(128).default(12),
  PASSWORD_MAX_LENGTH: z.coerce.number().int().min(16).max(256).default(128),
  PASSWORD_REQUIRE_UPPER: booleanFromEnv.default(true),
  PASSWORD_REQUIRE_LOWER: booleanFromEnv.default(true),
  PASSWORD_REQUIRE_NUMBER: booleanFromEnv.default(true),
  PASSWORD_REQUIRE_SYMBOL: booleanFromEnv.default(false),
  PASSWORD_RESET_TOKEN_MINUTES: z.coerce.number().int().min(5).max(120).default(30),
  BOOTSTRAP_TOKEN: z.preprocess(optionalString, z.string().min(32).max(256).optional()),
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
