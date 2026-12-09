import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import { DOCUMENT_AUDIT_ACTIONS, DOCUMENT_PERMISSIONS } from './constants';
import {
  accessibleBranchIds,
  assertPermission,
  documentError,
  optionalString,
  recordDocumentAudit,
  requiredString,
} from './shared';

function months(value: unknown, label: string): number | null {
  if (value === undefined || value === null || value === '') return null;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 1200) {
    throw documentError(
      400,
      'invalid_months',
      `${label} must be a whole number between 0 and 1200`,
    );
  }
  return parsed;
}

export interface RetentionPolicyView {
  id: string;
  code: string;
  nameEn: string;
  nameAr: string;
  retentionMonths: number | null;
  reviewMonths: number | null;
  disposalRequiresApproval: boolean;
  isActive: boolean;
}

function view(row: {
  id: string;
  code: string;
  nameEn: string;
  nameAr: string;
  retentionMonths: number | null;
  reviewMonths: number | null;
  disposalRequiresApproval: boolean;
  isActive: boolean;
}): RetentionPolicyView {
  return {
    id: row.id,
    code: row.code,
    nameEn: row.nameEn,
    nameAr: row.nameAr,
    retentionMonths: row.retentionMonths,
    reviewMonths: row.reviewMonths,
    disposalRequiresApproval: row.disposalRequiresApproval,
    isActive: row.isActive,
  };
}

export async function listRetentionPolicies(context: AuthContext): Promise<RetentionPolicyView[]> {
  assertPermission(context, DOCUMENT_PERMISSIONS.retentionView);
  const rows = await withSqliteRetry(() =>
    prisma.documentRetentionPolicy.findMany({
      where: { organizationId: context.user.organizationId },
      orderBy: [{ isActive: 'desc' }, { code: 'asc' }],
    }),
  );
  return rows.map(view);
}

export async function createRetentionPolicy(
  context: AuthContext,
  input: unknown,
): Promise<RetentionPolicyView> {
  assertPermission(context, DOCUMENT_PERMISSIONS.retentionManage);
  const body = input as Record<string, unknown>;
  const code = requiredString(body.code, 'Policy code', 40).toUpperCase();
  const existing = await withSqliteRetry(() =>
    prisma.documentRetentionPolicy.findFirst({
      where: { organizationId: context.user.organizationId, code },
      select: { id: true },
    }),
  );
  if (existing)
    throw documentError(409, 'policy_exists', 'A retention policy with this code exists');
  const row = await withSqliteRetry(() =>
    prisma.documentRetentionPolicy.create({
      data: {
        organizationId: context.user.organizationId,
        code,
        nameEn: requiredString(body.nameEn, 'English name', 120),
        nameAr: requiredString(body.nameAr, 'Arabic name', 120),
        retentionMonths: months(body.retentionMonths, 'Retention months'),
        reviewMonths: months(body.reviewMonths, 'Review months'),
        disposalRequiresApproval:
          body.disposalRequiresApproval === undefined
            ? true
            : Boolean(body.disposalRequiresApproval),
        createdBy: context.user.id,
      },
    }),
  );
  await recordDocumentAudit(prisma, context, {
    action: DOCUMENT_AUDIT_ACTIONS.configurationChanged,
    details: { policyId: row.id, change: 'created', code: row.code },
  });
  return view(row);
}

export async function updateRetentionPolicy(
  context: AuthContext,
  policyId: string,
  input: unknown,
): Promise<RetentionPolicyView> {
  assertPermission(context, DOCUMENT_PERMISSIONS.retentionManage);
  const existing = await withSqliteRetry(() =>
    prisma.documentRetentionPolicy.findFirst({
      where: { id: policyId, organizationId: context.user.organizationId },
    }),
  );
  if (!existing) throw documentError(404, 'policy_not_found', 'Retention policy was not found');
  const body = input as Record<string, unknown>;
  const row = await withSqliteRetry(() =>
    prisma.documentRetentionPolicy.update({
      where: { id: existing.id },
      data: {
        nameEn:
          body.nameEn === undefined
            ? existing.nameEn
            : requiredString(body.nameEn, 'English name', 120),
        nameAr:
          body.nameAr === undefined
            ? existing.nameAr
            : requiredString(body.nameAr, 'Arabic name', 120),
        retentionMonths:
          body.retentionMonths === undefined
            ? existing.retentionMonths
            : months(body.retentionMonths, 'Retention months'),
        reviewMonths:
          body.reviewMonths === undefined
            ? existing.reviewMonths
            : months(body.reviewMonths, 'Review months'),
        disposalRequiresApproval:
          body.disposalRequiresApproval === undefined
            ? existing.disposalRequiresApproval
            : Boolean(body.disposalRequiresApproval),
        isActive: body.isActive === undefined ? existing.isActive : Boolean(body.isActive),
        updatedBy: context.user.id,
      },
    }),
  );
  await recordDocumentAudit(prisma, context, {
    action: DOCUMENT_AUDIT_ACTIONS.configurationChanged,
    details: { policyId: row.id, change: 'updated', code: row.code },
  });
  return view(row);
}

export async function listRetentionEvents(context: AuthContext, documentId?: string) {
  assertPermission(context, DOCUMENT_PERMISSIONS.retentionView);
  const branches = await accessibleBranchIds(context);
  const rows = await withSqliteRetry(() =>
    prisma.documentRetentionEvent.findMany({
      where: {
        organizationId: context.user.organizationId,
        ...(documentId ? { documentId } : {}),
        ...(context.allBranches
          ? {}
          : { document: { OR: [{ branchId: null }, { branchId: { in: branches } }] } }),
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    }),
  );
  return rows.map((row) => ({
    id: row.id,
    documentId: row.documentId,
    eventType: row.eventType,
    previousStatus: row.previousStatus,
    newStatus: row.newStatus,
    reason: row.reason,
    actorId: row.actorId,
    createdAt: row.createdAt.toISOString(),
  }));
}

export async function listDocumentAudit(context: AuthContext) {
  assertPermission(context, DOCUMENT_PERMISSIONS.auditView);
  const branches = await accessibleBranchIds(context);
  const branchFilter = context.allBranches
    ? {}
    : {
        OR: [{ branchId: null }, { branchId: { in: branches } }],
      };
  const [audit, access] = await Promise.all([
    withSqliteRetry(() =>
      prisma.auditLog.findMany({
        where: {
          organizationId: context.user.organizationId,
          action: { startsWith: 'documents.' },
          ...branchFilter,
        },
        orderBy: { createdAt: 'desc' },
        take: 200,
      }),
    ),
    withSqliteRetry(() =>
      prisma.documentAccessLog.findMany({
        where: {
          organizationId: context.user.organizationId,
          ...(context.allBranches ? {} : { branchId: { in: branches } }),
        },
        orderBy: { createdAt: 'desc' },
        take: 200,
      }),
    ),
  ]);
  return {
    audit: audit.map((row) => ({
      id: row.id,
      action: row.action,
      entityId: row.entityId,
      actorId: row.actorId,
      branchId: row.branchId,
      details: row.details ? optionalString(row.details, 2000) : null,
      createdAt: row.createdAt.toISOString(),
    })),
    access: access.map((row) => ({
      id: row.id,
      documentId: row.documentId,
      versionId: row.versionId,
      userId: row.userId,
      action: row.action,
      branchId: row.branchId,
      ipAddress: row.ipAddress,
      userAgent: row.userAgent,
      createdAt: row.createdAt.toISOString(),
    })),
  };
}
