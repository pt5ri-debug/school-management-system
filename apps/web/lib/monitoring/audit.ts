import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { computeAuditEventHash } from '../audit';
import type { AuthContext } from '../security/session';
import { MONITORING_AUDIT_ACTIONS, MONITORING_PERMISSIONS } from './constants';
import {
  assertBranchAccess,
  auditMonitoring,
  getMonitoringConfiguration,
  recordCheckRun,
  requireAllBranches,
  requireMonitoringPermission,
} from './shared';

export interface AuditFilters {
  search?: string;
  actorId?: string;
  action?: string;
  category?: string;
  entityType?: string;
  entityId?: string;
  branchId?: string;
  severity?: string;
  outcome?: string;
  correlationId?: string;
  from?: Date;
  to?: Date;
  page?: number;
  pageSize?: number;
}

export interface AuditView {
  id: string;
  organizationId: string;
  branchId: string | null;
  actorType: string | null;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  details: string | null;
  severity: string;
  category: string | null;
  outcome: string;
  correlationId: string | null;
  eventHash: string | null;
  previousHash: string | null;
  createdAt: string;
}

function mapAudit(row: {
  id: string;
  organizationId: string;
  branchId: string | null;
  actorType: string | null;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  details: string | null;
  severity: string;
  category: string | null;
  outcome: string;
  correlationId: string | null;
  eventHash: string | null;
  previousHash: string | null;
  createdAt: Date;
}): AuditView {
  return {
    ...row,
    createdAt: row.createdAt.toISOString(),
  };
}

function scopeWhere(context: AuthContext, filters: AuditFilters) {
  const branchScope = context.allBranches
    ? filters.branchId
      ? { branchId: filters.branchId }
      : {}
    : { branchId: { in: [...context.branchIds] } };
  return {
    organizationId: context.user.organizationId,
    ...branchScope,
    ...(filters.actorId ? { actorId: filters.actorId } : {}),
    ...(filters.action ? { action: { contains: filters.action } } : {}),
    ...(filters.category ? { category: filters.category } : {}),
    ...(filters.entityType ? { entityType: filters.entityType } : {}),
    ...(filters.entityId ? { entityId: filters.entityId } : {}),
    ...(filters.severity ? { severity: filters.severity } : {}),
    ...(filters.outcome ? { outcome: filters.outcome } : {}),
    ...(filters.correlationId ? { correlationId: filters.correlationId } : {}),
    ...(filters.from || filters.to
      ? {
          createdAt: {
            ...(filters.from ? { gte: filters.from } : {}),
            ...(filters.to ? { lte: filters.to } : {}),
          },
        }
      : {}),
    ...(filters.search
      ? {
          AND: [
            {
              OR: [
                { action: { contains: filters.search } },
                { entityType: { contains: filters.search } },
                { entityId: { contains: filters.search } },
                { actorId: { contains: filters.search } },
                { details: { contains: filters.search } },
              ],
            },
          ],
        }
      : {}),
  };
}

export async function listMonitoringAudit(
  context: AuthContext,
  filters: AuditFilters,
): Promise<{
  items: AuditView[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}> {
  requireMonitoringPermission(context, MONITORING_PERMISSIONS.auditView);
  if (filters.branchId) assertBranchAccess(context, filters.branchId);
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(Math.max(filters.pageSize ?? 25, 1), 100);
  const where = scopeWhere(context, filters);
  const [rows, total] = await Promise.all([
    withSqliteRetry(() =>
      prisma.auditLog.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ),
    withSqliteRetry(() => prisma.auditLog.count({ where })),
  ]);
  return {
    items: rows.map(mapAudit),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function getSecurityEvents(
  context: AuthContext,
  filters: AuditFilters,
): Promise<{
  items: AuditView[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}> {
  requireMonitoringPermission(context, MONITORING_PERMISSIONS.securityView);
  if (filters.branchId) assertBranchAccess(context, filters.branchId);
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(Math.max(filters.pageSize ?? 25, 1), 100);
  const where = {
    AND: [
      scopeWhere(context, filters),
      { OR: [{ action: { startsWith: 'auth.' } }, { action: { startsWith: 'security.' } }] },
    ],
  };
  const [rows, total] = await Promise.all([
    withSqliteRetry(() =>
      prisma.auditLog.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ),
    withSqliteRetry(() => prisma.auditLog.count({ where })),
  ]);
  return {
    items: rows.map(mapAudit),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export interface AuditIntegrityResult {
  status: 'HEALTHY' | 'CRITICAL';
  totalRows: number;
  chainedRows: number;
  legacyRows: number;
  verifiedRows: number;
  brokenRows: number;
  chainMismatches: number;
  truncated: boolean;
  checkedAt: string;
  details: Array<{ id: string; issue: string }>;
}

export async function verifyAuditIntegrity(context: AuthContext): Promise<AuditIntegrityResult> {
  requireMonitoringPermission(context, MONITORING_PERMISSIONS.auditView);
  requireAllBranches(context);
  const maxRows = 50_000;
  const total = await withSqliteRetry(() =>
    prisma.auditLog.count({ where: { organizationId: context.user.organizationId } }),
  );
  const rows = await withSqliteRetry(() =>
    prisma.auditLog.findMany({
      where: { organizationId: context.user.organizationId },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: maxRows,
    }),
  );
  let brokenRows = 0;
  let chainMismatches = 0;
  let chainedRows = 0;
  let legacyRows = 0;
  let verifiedRows = 0;
  const details: Array<{ id: string; issue: string }> = [];
  const byHash = new Map<string, (typeof rows)[number]>();
  const childCounts = new Map<string, number>();
  const truncated = total > rows.length;
  const oldestChainedId = rows.find((row) => Boolean(row.eventHash))?.id;
  let rootCount = 0;
  for (const row of rows) {
    if (!row.eventHash) {
      legacyRows += 1;
      continue;
    }
    chainedRows += 1;
    const expected = computeAuditEventHash({
      organizationId: row.organizationId,
      branchId: row.branchId,
      actorType: row.actorType,
      actorId: row.actorId,
      action: row.action,
      entityType: row.entityType,
      entityId: row.entityId,
      details: row.details,
      severity: row.severity,
      category: row.category,
      outcome: row.outcome,
      correlationId: row.correlationId,
      createdAt: row.createdAt,
    });
    if (expected !== row.eventHash) {
      brokenRows += 1;
      if (details.length < 20) details.push({ id: row.id, issue: 'EVENT_HASH_MISMATCH' });
    } else {
      verifiedRows += 1;
    }
    if (byHash.has(row.eventHash)) {
      chainMismatches += 1;
      if (details.length < 20) details.push({ id: row.id, issue: 'DUPLICATE_EVENT_HASH' });
    } else {
      byHash.set(row.eventHash, row);
    }
  }
  for (const row of rows) {
    if (!row.eventHash) continue;
    if (row.previousHash === null) {
      rootCount += 1;
      continue;
    }
    if (!byHash.has(row.previousHash)) {
      // A bounded scan can start in the middle of the chain; only that boundary link is excused.
      if (!(truncated && row.id === oldestChainedId)) {
        chainMismatches += 1;
        if (details.length < 20) details.push({ id: row.id, issue: 'CHAIN_LINK_MISSING' });
      }
      continue;
    }
    childCounts.set(row.previousHash, (childCounts.get(row.previousHash) ?? 0) + 1);
  }
  if (rootCount > 1) {
    chainMismatches += rootCount - 1;
    if (details.length < 20)
      details.push({ id: rows[0]?.id ?? 'unknown', issue: 'MULTIPLE_ROOTS' });
  }
  for (const [parentHash, count] of childCounts) {
    if (count > 1) {
      chainMismatches += count - 1;
      if (details.length < 20) {
        const child = rows.find((row) => row.previousHash === parentHash);
        details.push({ id: child?.id ?? parentHash, issue: 'CHAIN_FORK' });
      }
    }
  }
  const status = brokenRows > 0 || chainMismatches > 0 ? 'CRITICAL' : 'HEALTHY';
  const checkedAt = new Date().toISOString();
  const result: AuditIntegrityResult = {
    status,
    totalRows: total,
    chainedRows,
    legacyRows,
    verifiedRows,
    brokenRows,
    chainMismatches,
    truncated,
    checkedAt,
    details,
  };
  await recordCheckRun({
    context,
    checkType: 'AUDIT',
    status,
    summaryEn:
      status === 'HEALTHY'
        ? 'Audit integrity verification passed'
        : 'Audit integrity verification found issues',
    summaryAr:
      status === 'HEALTHY'
        ? 'نجح التحقق من سلامة سجل التدقيق'
        : 'وجد التحقق من سلامة سجل التدقيق مشكلات',
    details: result as unknown as Record<string, unknown>,
  });
  await auditMonitoring(
    context,
    MONITORING_AUDIT_ACTIONS.auditIntegrityVerified,
    'audit_log',
    null,
    { status, brokenRows, chainMismatches, checkedRows: rows.length },
    null,
    status === 'HEALTHY' ? 'INFO' : 'CRITICAL',
  );
  return result;
}

export async function exportMonitoringAudit(context: AuthContext, filters: AuditFilters) {
  requireMonitoringPermission(context, MONITORING_PERMISSIONS.auditExport);
  if (filters.branchId) assertBranchAccess(context, filters.branchId);
  const rows = await withSqliteRetry(() =>
    prisma.auditLog.findMany({
      where: scopeWhere(context, filters),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 5000,
    }),
  );
  const items = rows.map(mapAudit);
  await auditMonitoring(context, MONITORING_AUDIT_ACTIONS.auditExported, 'audit_log', null, {
    exportedRows: items.length,
    filters: { ...filters, from: filters.from?.toISOString(), to: filters.to?.toISOString() },
  });
  return { exportedAt: new Date().toISOString(), count: items.length, items };
}

export async function getAuditRetentionSummary(context: AuthContext) {
  requireMonitoringPermission(context, MONITORING_PERMISSIONS.retentionManage);
  requireAllBranches(context);
  const config = await getMonitoringConfiguration(context);
  const cutoff = new Date(Date.now() - config.auditRetentionDays * 86_400_000);
  const [total, olderThanPolicy] = await Promise.all([
    withSqliteRetry(() =>
      prisma.auditLog.count({ where: { organizationId: context.user.organizationId } }),
    ),
    withSqliteRetry(() =>
      prisma.auditLog.count({
        where: { organizationId: context.user.organizationId, createdAt: { lt: cutoff } },
      }),
    ),
  ]);
  return {
    auditRetentionDays: config.auditRetentionDays,
    cutoff: cutoff.toISOString(),
    total,
    olderThanPolicy,
    automaticDeletion: false,
  };
}
