import 'server-only';
import type { Prisma, PrismaClient } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { SecurityError } from '../security/errors';
import { hasPermission } from '../security/authorization';
import type { AuthContext } from '../security/session';
import type { SettingScope, SettingValueType } from './constants';

export type SettingsClient = Pick<PrismaClient, 'configurationChange'> | Prisma.TransactionClient;

export function settingsError(status: number, code: string, message: string): SecurityError {
  return new SecurityError(status, code, message);
}

export function requirePermission(context: AuthContext, permission: string): void {
  if (!hasPermission(context, permission)) {
    throw settingsError(403, 'forbidden', 'You do not have permission to perform this action');
  }
}

export function requireAnyPermission(context: AuthContext, permissions: readonly string[]): void {
  if (!permissions.some((permission) => hasPermission(context, permission))) {
    throw settingsError(403, 'forbidden', 'You do not have permission to perform this action');
  }
}

export function requireAllBranches(context: AuthContext): void {
  if (!context.allBranches) {
    throw settingsError(
      403,
      'all_branches_required',
      'This organization-wide action requires all-branch access',
    );
  }
}

export function optionalString(value: unknown, max: number): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string') {
    throw settingsError(400, 'invalid_value', 'A text value is required');
  }
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length > max) {
    throw settingsError(400, 'value_too_long', 'The value exceeds the permitted length');
  }
  return trimmed;
}

export function requiredString(value: unknown, label: string, max: number): string {
  const text = optionalString(value, max);
  if (!text) throw settingsError(400, 'value_required', `${label} is required`);
  return text;
}

export function stringArray(value: unknown, label: string, max = 20): string[] {
  if (value === null || value === undefined) return [];
  if (!Array.isArray(value)) {
    throw settingsError(400, 'invalid_value', `${label} must be a list`);
  }
  const values = value.map((item) => {
    if (typeof item !== 'string') {
      throw settingsError(400, 'invalid_value', `${label} must contain text values`);
    }
    return item.trim();
  });
  if (values.some((item) => item.length === 0)) {
    throw settingsError(400, 'invalid_value', `${label} cannot contain empty values`);
  }
  return [...new Set(values)].slice(0, max);
}

export function parseJsonArray(value: string | null | undefined): string[] {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : [];
  } catch {
    return [];
  }
}

export function parseJsonObject(value: string | null | undefined): Record<string, unknown> {
  if (!value) return {};
  try {
    const parsed = JSON.parse(value) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export function jsonValue(value: unknown): string {
  return JSON.stringify(value ?? null);
}

export function parseJsonValue(value: string | null): unknown {
  if (value === null) return null;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}

export function dateOnly(value: Date | null | undefined): string | null {
  return value ? value.toISOString().slice(0, 10) : null;
}

export function parseDate(value: unknown, label: string): Date | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw settingsError(400, 'invalid_date', `${label} must use YYYY-MM-DD`);
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) {
    throw settingsError(400, 'invalid_date', `${label} is not a valid date`);
  }
  return date;
}

export function branchScopeKey(branchId: string | null | undefined): string {
  return branchId ? `BRANCH:${branchId}` : 'ORG';
}

export function scopeIdFor(context: AuthContext, branchId: string | null | undefined): string {
  return branchId ?? context.user.organizationId;
}

export async function recordConfigurationChange(
  client: SettingsClient,
  context: AuthContext,
  input: {
    scope: SettingScope;
    scopeId: string;
    branchId?: string | null;
    key: string;
    valueType: SettingValueType;
    previousValue: unknown;
    newValue: unknown;
    outcome?: 'APPLIED' | 'RESTORED' | 'IMPORTED' | 'REJECTED';
    reason?: string | null;
    sensitive?: boolean;
  },
): Promise<void> {
  const redact = input.sensitive === true;
  await client.configurationChange.create({
    data: {
      organizationId: context.user.organizationId,
      branchId: input.branchId ?? null,
      scope: input.scope,
      scopeId: input.scopeId,
      key: input.key,
      previousValueJson: redact ? '"[redacted]"' : jsonValue(input.previousValue),
      newValueJson: redact ? '"[redacted]"' : jsonValue(input.newValue),
      valueType: input.valueType,
      outcome: input.outcome ?? 'APPLIED',
      reason: input.reason ?? null,
      actorId: context.user.id,
    },
  });
}

export async function organizationRow(context: AuthContext) {
  return withSqliteRetry(() =>
    prisma.organization.findUniqueOrThrow({ where: { id: context.user.organizationId } }),
  );
}

export function isUniqueViolation(error: unknown): boolean {
  return Boolean(
    error &&
    typeof error === 'object' &&
    'code' in error &&
    (error as { code?: unknown }).code === 'P2002',
  );
}

export function mapUniqueError(error: unknown, message: string): never {
  if (isUniqueViolation(error)) {
    throw settingsError(409, 'duplicate', message);
  }
  throw error;
}
