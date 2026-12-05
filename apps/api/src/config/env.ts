import type { LogLevel } from '@nestjs/common';
import { postgresConnectionStringSchema } from '@sms/validation';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  DATABASE_URL: postgresConnectionStringSchema,
  CORS_ORIGINS: z.string().min(1).default('http://localhost:3000'),
  LOG_LEVEL: z.enum(['error', 'warn', 'log', 'debug', 'verbose']).default('log'),
});

export type AppEnvironment = z.infer<typeof envSchema>;

const LOGGER_LEVELS: Record<AppEnvironment['LOG_LEVEL'], readonly LogLevel[]> = {
  error: ['error', 'fatal'],
  warn: ['error', 'warn', 'fatal'],
  log: ['error', 'warn', 'log', 'fatal'],
  debug: ['error', 'warn', 'log', 'debug', 'fatal'],
  verbose: ['error', 'warn', 'log', 'debug', 'verbose', 'fatal'],
};

export function loggerLevelsFor(level: AppEnvironment['LOG_LEVEL']): LogLevel[] {
  return [...LOGGER_LEVELS[level]];
}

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

export function parseCorsOrigins(value: string, nodeEnv: AppEnvironment['NODE_ENV']): string[] {
  const origins = value
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (origins.length === 0) {
    throw new Error('CORS_ORIGINS must contain at least one origin');
  }

  const normalizedOrigins: string[] = [];
  for (const origin of origins) {
    if (origin === '*') {
      if (nodeEnv === 'production') {
        throw new Error('CORS_ORIGINS cannot use a wildcard in production');
      }
      normalizedOrigins.push(origin);
      continue;
    }

    const url = new URL(origin);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      throw new Error('CORS_ORIGINS entries must use http or https');
    }
    if (url.pathname !== '/' || url.search || url.hash || url.username || url.password) {
      throw new Error(
        'CORS_ORIGINS entries must be origins without paths, queries, fragments, or credentials',
      );
    }
    normalizedOrigins.push(url.origin);
  }

  return normalizedOrigins;
}
