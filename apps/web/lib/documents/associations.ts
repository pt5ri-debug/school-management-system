import 'server-only';
import type { Prisma, PrismaClient } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { assertBranchAccess } from '../security/authorization';
import type { AuthContext } from '../security/session';
import {
  ASSOCIATION_TARGETS,
  DOCUMENT_AUDIT_ACTIONS,
  DOCUMENT_PERMISSIONS,
  type AssociationTarget,
} from './constants';
import { canAccessAssociation } from './access';
import {
  assertPermission,
  documentError,
  optionalString,
  recordDocumentAudit,
  requiredString,
} from './shared';

type Client = Prisma.TransactionClient | PrismaClient;

export interface AssociationInput {
  entityType: string;
  entityId: string;
  label?: string | null;
}

export interface ResolvedAssociation extends AssociationInput {
  branchId: string | null;
}

interface TargetRow {
  id: string;
  branch_id: string | null;
}

function targetFor(entityType: string): AssociationTarget {
  const target = ASSOCIATION_TARGETS[entityType];
  if (!target)
    throw documentError(400, 'invalid_association', 'The association type is not supported');
  return target;
}

async function findTarget(
  client: Client,
  context: AuthContext,
  entityType: string,
  entityId: string,
): Promise<{ target: AssociationTarget; row: TargetRow }> {
  const target = targetFor(entityType);
  if (!context.permissions.has(target.permission)) {
    throw documentError(403, 'forbidden', 'You cannot access this business record');
  }
  const branchColumn = target.hasBranch ? 'branch_id' : 'NULL AS branch_id';
  const rows = (await client.$queryRawUnsafe(
    `SELECT id, ${branchColumn} FROM "${target.table}" WHERE id = ? AND organization_id = ? LIMIT 1`,
    entityId,
    context.user.organizationId,
  )) as TargetRow[];
  const row = rows[0];
  if (!row) throw documentError(404, 'association_not_found', 'The business record was not found');
  if (row.branch_id && !context.allBranches && !context.branchIds.has(row.branch_id)) {
    throw documentError(404, 'association_not_found', 'The business record was not found');
  }
  return { target, row };
}

export function normalizeAssociationInput(input: unknown): AssociationInput[] {
  if (!Array.isArray(input))
    throw documentError(400, 'invalid_association', 'Associations must be an array');
  if (input.length > 20) throw documentError(400, 'too_many_associations', 'Too many associations');
  return input.map((item) => {
    const record = item as Record<string, unknown>;
    const entityType = requiredString(record.entityType, 'Association type', 50).toUpperCase();
    if (!ASSOCIATION_TARGETS[entityType]) {
      throw documentError(400, 'invalid_association', 'The association type is not supported');
    }
    return {
      entityType,
      entityId: requiredString(record.entityId, 'Association record', 100),
      label: optionalString(record.label, 160),
    };
  });
}

export async function resolveAssociations(
  client: Client,
  context: AuthContext,
  inputs: AssociationInput[],
): Promise<ResolvedAssociation[]> {
  const seen = new Set<string>();
  const resolved: ResolvedAssociation[] = [];
  for (const input of inputs) {
    const key = `${input.entityType}:${input.entityId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const { row } = await findTarget(client, context, input.entityType, input.entityId);
    resolved.push({ ...input, branchId: row.branch_id ?? null });
  }
  return resolved;
}

export async function createAssociations(
  client: Client,
  context: AuthContext,
  documentId: string,
  documentBranchId: string | null,
  inputs: AssociationInput[],
): Promise<void> {
  const resolved = await resolveAssociations(client, context, inputs);
  for (const association of resolved) {
    const existing = await client.documentAssociation.findFirst({
      where: {
        organizationId: context.user.organizationId,
        documentId,
        entityType: association.entityType,
        entityId: association.entityId,
      },
    });
    if (existing) {
      if (!existing.isActive) {
        await client.documentAssociation.update({
          where: { id: existing.id },
          data: { isActive: true, removedAt: null, removedBy: null },
        });
      }
      continue;
    }
    await client.documentAssociation.create({
      data: {
        organizationId: context.user.organizationId,
        branchId: association.branchId ?? documentBranchId,
        documentId,
        entityType: association.entityType,
        entityId: association.entityId,
        label: association.label ?? null,
        createdBy: context.user.id,
      },
    });
    await recordDocumentAudit(client, context, {
      branchId: association.branchId ?? documentBranchId,
      documentId,
      action: DOCUMENT_AUDIT_ACTIONS.associationAdded,
      details: { entityType: association.entityType, entityId: association.entityId },
    });
  }
}

export async function listAccessibleAssociations(
  context: AuthContext,
  documentId: string,
): Promise<
  Array<{
    id: string;
    entityType: string;
    entityId: string;
    label: string | null;
    branchId: string | null;
    typeLabelEn: string;
    typeLabelAr: string;
  }>
> {
  const rows = await withSqliteRetry(() =>
    prisma.documentAssociation.findMany({
      where: { organizationId: context.user.organizationId, documentId, isActive: true },
      orderBy: { createdAt: 'asc' },
    }),
  );
  return rows
    .filter((row) =>
      canAccessAssociation(context, {
        entityType: row.entityType,
        branchId: row.branchId,
        isActive: row.isActive,
      }),
    )
    .map((row) => {
      const target = ASSOCIATION_TARGETS[row.entityType];
      return {
        id: row.id,
        entityType: row.entityType,
        entityId: row.entityId,
        label: row.label,
        branchId: row.branchId,
        typeLabelEn: target?.labelEn ?? row.entityType,
        typeLabelAr: target?.labelAr ?? row.entityType,
      };
    });
}

export async function addDocumentAssociation(
  context: AuthContext,
  documentId: string,
  input: unknown,
): Promise<void> {
  assertPermission(context, DOCUMENT_PERMISSIONS.documentAssociate);
  const document = await withSqliteRetry(() =>
    prisma.document.findFirst({
      where: { id: documentId, organizationId: context.user.organizationId },
      select: { id: true, branchId: true },
    }),
  );
  if (!document) throw documentError(404, 'document_not_found', 'Document was not found');
  if (document.branchId) await assertBranchAccess(context, document.branchId);
  const normalized = normalizeAssociationInput(Array.isArray(input) ? input : [input]);
  await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      await createAssociations(tx, context, documentId, document.branchId, normalized);
    }),
  );
}

export async function removeDocumentAssociation(
  context: AuthContext,
  documentId: string,
  associationId: string,
): Promise<void> {
  assertPermission(context, DOCUMENT_PERMISSIONS.documentAssociate);
  const document = await withSqliteRetry(() =>
    prisma.document.findFirst({
      where: { id: documentId, organizationId: context.user.organizationId },
      select: { branchId: true },
    }),
  );
  if (!document) throw documentError(404, 'document_not_found', 'Document was not found');
  if (document.branchId) await assertBranchAccess(context, document.branchId);
  const association = await withSqliteRetry(() =>
    prisma.documentAssociation.findFirst({
      where: {
        id: associationId,
        documentId,
        organizationId: context.user.organizationId,
        isActive: true,
      },
    }),
  );
  if (!association) throw documentError(404, 'association_not_found', 'Association was not found');
  await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      await tx.documentAssociation.update({
        where: { id: association.id },
        data: { isActive: false, removedAt: new Date(), removedBy: context.user.id },
      });
      await recordDocumentAudit(tx, context, {
        branchId: association.branchId,
        documentId,
        action: DOCUMENT_AUDIT_ACTIONS.associationRemoved,
        details: { entityType: association.entityType, entityId: association.entityId },
      });
    }),
  );
}
