import 'server-only';
import crypto from 'node:crypto';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { SecurityError } from '../security/errors';
import { hasPermission } from '../security/authorization';
import type { AuthContext } from '../security/session';
import { recordAuditEvent } from '../audit';
import { MONITORING_AUDIT_ACTIONS, MONITORING_PERMISSIONS } from './constants';
import { sanitizeText } from './sanitize';
import type { CheckType, ComponentStatus } from './constants';

export function monitoringError(status: number, code: string, message: string): SecurityError {
  return new SecurityError(status, code, message);
}

export function requireMonitoringPermission(context: AuthContext, permission: string): void {
  if (!hasPermission(context, permission)) {
    throw monitoringError(403, 'forbidden', 'You do not have permission for this operation');
  }
}

export function requireAllBranches(context: AuthContext): void {
  if (!context.allBranches) {
    throw monitoringError(
      403,
      'forbidden',
      'Organization-wide monitoring requires all-branch access',
    );
  }
}

export function assertBranchAccess(
  context: AuthContext,
  branchId: string | null | undefined,
): void {
  if (!branchId) return;
  if (!context.allBranches && !context.branchIds.has(branchId)) {
    throw monitoringError(403, 'forbidden', 'You do not have access to this branch');
  }
}

export function scopeKey(organizationId: string | null, branchId: string | null): string {
  return `${organizationId ?? 'system'}:${branchId ?? 'organization'}`;
}

export function correlationIdFromRequest(request: Request): string {
  const supplied = request.headers.get('x-correlation-id')?.trim();
  if (supplied && /^[A-Za-z0-9._:-]{8,80}$/.test(supplied)) return supplied;
  return crypto.randomUUID();
}

export { sanitizeText, redactSecrets, safeErrorMessage } from './sanitize';

export async function getMonitoringConfiguration(context: AuthContext) {
  return withSqliteRetry(() =>
    prisma.monitoringConfiguration.upsert({
      where: { organizationId: context.user.organizationId },
      create: { organizationId: context.user.organizationId },
      update: {},
    }),
  );
}

export async function recordCheckRun(input: {
  context: AuthContext;
  checkType: CheckType;
  status: ComponentStatus;
  summaryEn: string;
  summaryAr: string;
  details?: Record<string, unknown> | null;
  branchId?: string | null;
}) {
  return withSqliteRetry(() =>
    prisma.healthCheckRun.create({
      data: {
        organizationId: input.context.user.organizationId,
        branchId: input.branchId ?? null,
        checkType: input.checkType,
        status: input.status,
        summaryEn: input.summaryEn,
        summaryAr: input.summaryAr,
        detailsJson: input.details ? JSON.stringify(input.details) : null,
        performedBy: input.context.user.id,
      },
    }),
  );
}

export async function auditMonitoring(
  context: AuthContext,
  action: string,
  entityType: string,
  entityId: string | null,
  details: Record<string, unknown> | null,
  branchId: string | null = null,
  severity: 'INFO' | 'WARN' | 'ERROR' | 'CRITICAL' = 'INFO',
) {
  await recordAuditEvent(prisma, {
    organizationId: context.user.organizationId,
    branchId,
    actorType: 'user',
    actorId: context.user.id,
    action,
    entityType,
    entityId,
    details,
    severity: severity === 'CRITICAL' ? 'ERROR' : severity,
    category: 'monitoring',
    outcome: 'SUCCESS',
  });
}

export async function auditMonitoringFailure(
  context: AuthContext,
  action: string,
  entityType: string,
  entityId: string | null,
  reason: string,
) {
  await recordAuditEvent(prisma, {
    organizationId: context.user.organizationId,
    actorType: 'user',
    actorId: context.user.id,
    action,
    entityType,
    entityId,
    details: { reason: sanitizeText(reason, 500) },
    severity: 'WARN',
    category: 'monitoring',
    outcome: 'FAILURE',
  });
}

export function monitoringPermissionList(): string[] {
  return Object.values(MONITORING_PERMISSIONS);
}

export function worstStatus(statuses: ComponentStatus[]): ComponentStatus {
  if (statuses.includes('CRITICAL')) return 'CRITICAL';
  if (statuses.includes('WARNING')) return 'WARNING';
  if (statuses.includes('UNKNOWN')) return 'UNKNOWN';
  return 'HEALTHY';
}

export function parseSafeJson(value: string | null): unknown {
  if (!value) return null;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}

export async function latestCheck(context: AuthContext, checkType: CheckType) {
  return withSqliteRetry(() =>
    prisma.healthCheckRun.findFirst({
      where: { organizationId: context.user.organizationId, checkType },
      orderBy: { createdAt: 'desc' },
    }),
  );
}

export { MONITORING_AUDIT_ACTIONS };
