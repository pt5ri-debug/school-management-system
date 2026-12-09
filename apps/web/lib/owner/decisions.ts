import 'server-only';
import type { Prisma } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import type { AuthContext } from '../security/session';
import type { z } from 'zod';
import type { ownerDecisionActionSchema, ownerDecisionCreateSchema } from './schemas';
import { OWNER_AUDIT_ACTIONS, OWNER_PERMISSIONS } from './constants';
import {
  ensureOwnerSettings,
  nextOwnerReference,
  ownerBranchIds,
  ownerError,
  recordOwnerAudit,
  requireOwnerAuthority,
  requireOwnerBranch,
} from './shared';

type DecisionCreateInput = z.infer<typeof ownerDecisionCreateSchema>;
type DecisionActionInput = z.infer<typeof ownerDecisionActionSchema>;

function effectiveStatus(decision: { status: string; dueDate: Date | null }) {
  if (
    decision.dueDate &&
    decision.dueDate.getTime() < Date.now() &&
    ['ISSUED', 'ACKNOWLEDGED', 'IN_PROGRESS'].includes(decision.status)
  ) {
    return 'OVERDUE';
  }
  return decision.status;
}

async function validateScope(
  context: AuthContext,
  branchId: string | null | undefined,
  allBranches: boolean,
  scopeBranchIds: string[],
  assignedToUserId: string | null | undefined,
) {
  if (allBranches && branchId) {
    throw ownerError(400, 'scope_conflict', 'An all-branch decision cannot have a single branch');
  }
  if (!allBranches && !branchId && scopeBranchIds.length === 0) {
    throw ownerError(400, 'scope_required', 'A branch or explicit scope is required');
  }
  if (branchId) await requireOwnerBranch(context, branchId);
  for (const id of scopeBranchIds) await requireOwnerBranch(context, id);
  if (assignedToUserId) {
    const user = await prisma.user.findFirst({
      where: { id: assignedToUserId, organizationId: context.user.organizationId, isActive: true },
    });
    if (!user) throw ownerError(404, 'assignee_not_found', 'Assigned user was not found');
  }
}

export async function createDecision(context: AuthContext, input: DecisionCreateInput) {
  await requireOwnerAuthority(context, OWNER_PERMISSIONS.decisionManage);
  await validateScope(
    context,
    input.branchId ?? null,
    input.allBranches,
    input.scopeBranchIds,
    input.assignedToUserId ?? null,
  );
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const decisionNumber = await nextOwnerReference(
        tx,
        context.user.organizationId,
        'owner-decision',
        'ODR',
      );
      const decision = await tx.ownerDecision.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: input.branchId ?? null,
          allBranches: input.allBranches,
          decisionNumber,
          titleEn: input.titleEn,
          titleAr: input.titleAr,
          bodyEn: input.bodyEn,
          bodyAr: input.bodyAr,
          effectiveDate: input.effectiveDate ?? null,
          priority: input.priority,
          status: 'DRAFT',
          assignedToUserId: input.assignedToUserId ?? null,
          dueDate: input.dueDate ?? null,
          scopeJson: JSON.stringify({
            branchIds: input.scopeBranchIds,
            departmentIds: input.scopeDepartmentIds,
          }),
          createdBy: context.user.id,
        },
      });
      await tx.ownerDecisionEvent.create({
        data: {
          organizationId: decision.organizationId,
          decisionId: decision.id,
          action: 'CREATED',
          actorId: context.user.id,
          toStatus: 'DRAFT',
        },
      });
      await recordOwnerAudit(tx, {
        context,
        branchId: decision.branchId,
        action: OWNER_AUDIT_ACTIONS.decisionCreated,
        entityType: 'owner_decision',
        entityId: decision.id,
        details: { decisionNumber },
      });
      return decision;
    }),
  );
}

export async function updateDecision(
  context: AuthContext,
  decisionId: string,
  input: DecisionCreateInput,
) {
  await requireOwnerAuthority(context, OWNER_PERMISSIONS.decisionManage);
  await validateScope(
    context,
    input.branchId ?? null,
    input.allBranches,
    input.scopeBranchIds,
    input.assignedToUserId ?? null,
  );
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const decision = await tx.ownerDecision.findFirst({
        where: { id: decisionId, organizationId: context.user.organizationId },
      });
      if (!decision) throw ownerError(404, 'not_found', 'Decision was not found');
      if (decision.status !== 'DRAFT')
        throw ownerError(409, 'invalid_status', 'Only draft decisions can be edited');
      const updated = await tx.ownerDecision.update({
        where: { organizationId_id: { organizationId: decision.organizationId, id: decision.id } },
        data: {
          branchId: input.branchId ?? null,
          allBranches: input.allBranches,
          titleEn: input.titleEn,
          titleAr: input.titleAr,
          bodyEn: input.bodyEn,
          bodyAr: input.bodyAr,
          effectiveDate: input.effectiveDate ?? null,
          priority: input.priority,
          assignedToUserId: input.assignedToUserId ?? null,
          dueDate: input.dueDate ?? null,
          scopeJson: JSON.stringify({
            branchIds: input.scopeBranchIds,
            departmentIds: input.scopeDepartmentIds,
          }),
          version: { increment: 1 },
        },
      });
      await tx.ownerDecisionEvent.create({
        data: {
          organizationId: decision.organizationId,
          decisionId: decision.id,
          action: 'UPDATED',
          actorId: context.user.id,
          metadataJson: JSON.stringify({ version: updated.version }),
        },
      });
      await recordOwnerAudit(tx, {
        context,
        branchId: updated.branchId,
        action: OWNER_AUDIT_ACTIONS.decisionUpdated,
        entityType: 'owner_decision',
        entityId: updated.id,
        details: { version: updated.version },
      });
      return updated;
    }),
  );
}

export async function listDecisions(
  context: AuthContext,
  filters: {
    page: number;
    pageSize: number;
    status?: string;
    branchId?: string;
    q?: string;
    assignedToMe?: boolean;
  },
) {
  if (
    !hasPermission(context, OWNER_PERMISSIONS.decisionView) &&
    !hasPermission(context, OWNER_PERMISSIONS.decisionAcknowledge)
  ) {
    throw ownerError(403, 'forbidden', 'You cannot view decisions');
  }
  const branches = await ownerBranchIds(context);
  const where: Prisma.OwnerDecisionWhereInput = {
    organizationId: context.user.organizationId,
    ...(filters.branchId
      ? {
          OR: [
            { branchId: filters.branchId },
            { allBranches: true },
            { scopeJson: { contains: filters.branchId } },
          ],
        }
      : { OR: [{ branchId: { in: branches } }, { allBranches: true }, { branchId: null }] }),
    ...(filters.assignedToMe ? { assignedToUserId: context.user.id } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.q
      ? {
          AND: [
            {
              OR: [
                { decisionNumber: { contains: filters.q } },
                { titleEn: { contains: filters.q } },
                { titleAr: { contains: filters.q } },
                { bodyEn: { contains: filters.q } },
                { bodyAr: { contains: filters.q } },
              ],
            },
          ],
        }
      : {}),
  };
  const [total, items] = await Promise.all([
    withSqliteRetry(() => prisma.ownerDecision.count({ where })),
    withSqliteRetry(() =>
      prisma.ownerDecision.findMany({
        where,
        include: {
          branch: { select: { id: true, code: true, nameEn: true, nameAr: true } },
          assignedTo: { select: { id: true, nameEn: true, nameAr: true, email: true } },
          acknowledgements: { select: { userId: true, acknowledgedAt: true } },
        },
        orderBy: [{ issuedAt: 'desc' }, { createdAt: 'desc' }],
        skip: (filters.page - 1) * filters.pageSize,
        take: filters.pageSize,
      }),
    ),
  ]);
  return {
    items: items.map((item) => ({ ...item, effectiveStatus: effectiveStatus(item) })),
    meta: {
      total,
      page: filters.page,
      pageSize: filters.pageSize,
      pageCount: Math.ceil(total / filters.pageSize),
    },
  };
}

export async function getDecision(context: AuthContext, decisionId: string) {
  if (
    !hasPermission(context, OWNER_PERMISSIONS.decisionView) &&
    !hasPermission(context, OWNER_PERMISSIONS.decisionAcknowledge)
  ) {
    throw ownerError(403, 'forbidden', 'You cannot view decisions');
  }
  const decision = await withSqliteRetry(() =>
    prisma.ownerDecision.findFirst({
      where: { id: decisionId, organizationId: context.user.organizationId },
      include: {
        branch: true,
        assignedTo: { select: { id: true, nameEn: true, nameAr: true, email: true } },
        createdByUser: { select: { id: true, nameEn: true, nameAr: true, email: true } },
        issuedByUser: { select: { id: true, nameEn: true, nameAr: true, email: true } },
        events: {
          include: { actor: { select: { id: true, nameEn: true, nameAr: true, email: true } } },
          orderBy: { createdAt: 'asc' },
        },
        acknowledgements: {
          include: { user: { select: { id: true, nameEn: true, nameAr: true, email: true } } },
          orderBy: { acknowledgedAt: 'asc' },
        },
      },
    }),
  );
  if (!decision) throw ownerError(404, 'not_found', 'Decision was not found');
  if (decision.branchId) await requireOwnerBranch(context, decision.branchId);
  return { ...decision, effectiveStatus: effectiveStatus(decision) };
}

export async function performDecisionAction(
  context: AuthContext,
  decisionId: string,
  input: DecisionActionInput,
) {
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const decision = await tx.ownerDecision.findFirst({
        where: { id: decisionId, organizationId: context.user.organizationId },
      });
      if (!decision) throw ownerError(404, 'not_found', 'Decision was not found');
      if (decision.branchId) await requireOwnerBranch(context, decision.branchId);
      const fromStatus = decision.status;
      let toStatus = decision.status;
      if (input.action === 'ISSUE') {
        await requireOwnerAuthority(context, OWNER_PERMISSIONS.decisionManage);
        if (decision.status !== 'DRAFT')
          throw ownerError(409, 'invalid_status', 'Only draft decisions can be issued');
        if (!decision.assignedToUserId)
          throw ownerError(400, 'assignee_required', 'An assigned user is required');
        toStatus = 'ISSUED';
        await tx.ownerDecision.update({
          where: {
            organizationId_id: { organizationId: decision.organizationId, id: decision.id },
          },
          data: {
            status: toStatus,
            issuedAt: new Date(),
            issuedBy: context.user.id,
            version: { increment: 1 },
          },
        });
      } else if (input.action === 'ACKNOWLEDGE') {
        if (!hasPermission(context, OWNER_PERMISSIONS.decisionAcknowledge)) {
          throw ownerError(403, 'forbidden', 'You cannot acknowledge decisions');
        }
        if (decision.assignedToUserId && decision.assignedToUserId !== context.user.id) {
          throw ownerError(
            403,
            'not_assignee',
            'Only the assigned user can acknowledge this decision',
          );
        }
        if (!['ISSUED', 'ACKNOWLEDGED', 'IN_PROGRESS'].includes(decision.status)) {
          throw ownerError(409, 'invalid_status', 'The decision cannot be acknowledged');
        }
        const existing = await tx.ownerDecisionAcknowledgement.findUnique({
          where: {
            organizationId_decisionId_userId: {
              organizationId: decision.organizationId,
              decisionId: decision.id,
              userId: context.user.id,
            },
          },
        });
        if (existing)
          throw ownerError(409, 'already_acknowledged', 'The decision is already acknowledged');
        await tx.ownerDecisionAcknowledgement.create({
          data: {
            organizationId: decision.organizationId,
            decisionId: decision.id,
            userId: context.user.id,
            note: input.note ?? null,
          },
        });
        toStatus = 'ACKNOWLEDGED';
        await tx.ownerDecision.update({
          where: {
            organizationId_id: { organizationId: decision.organizationId, id: decision.id },
          },
          data: { status: toStatus },
        });
      } else if (input.action === 'START') {
        if (
          !hasPermission(context, OWNER_PERMISSIONS.decisionManage) &&
          decision.assignedToUserId !== context.user.id
        ) {
          throw ownerError(403, 'forbidden', 'You cannot start this decision');
        }
        if (!['ISSUED', 'ACKNOWLEDGED', 'IN_PROGRESS'].includes(decision.status)) {
          throw ownerError(409, 'invalid_status', 'The decision cannot be started');
        }
        toStatus = 'IN_PROGRESS';
        await tx.ownerDecision.update({
          where: {
            organizationId_id: { organizationId: decision.organizationId, id: decision.id },
          },
          data: { status: toStatus },
        });
      } else if (input.action === 'COMPLETE') {
        if (
          !hasPermission(context, OWNER_PERMISSIONS.decisionManage) &&
          decision.assignedToUserId !== context.user.id
        ) {
          throw ownerError(403, 'forbidden', 'You cannot complete this decision');
        }
        if (!['ACKNOWLEDGED', 'IN_PROGRESS'].includes(decision.status)) {
          throw ownerError(409, 'invalid_status', 'The decision cannot be completed');
        }
        const settings = await ensureOwnerSettings(tx, decision.organizationId, context.user.id);
        if (settings.requireDecisionAck && !input.completionEvidence) {
          throw ownerError(400, 'completion_evidence_required', 'Completion evidence is required');
        }
        toStatus = 'COMPLETED';
        await tx.ownerDecision.update({
          where: {
            organizationId_id: { organizationId: decision.organizationId, id: decision.id },
          },
          data: {
            status: toStatus,
            completedAt: new Date(),
            completionEvidence: input.completionEvidence ?? null,
          },
        });
      } else if (input.action === 'CANCEL') {
        await requireOwnerAuthority(context, OWNER_PERMISSIONS.decisionManage);
        if (!input.reason)
          throw ownerError(400, 'reason_required', 'A cancellation reason is required');
        if (['COMPLETED', 'CANCELLED'].includes(decision.status)) {
          throw ownerError(409, 'invalid_status', 'The decision cannot be cancelled');
        }
        toStatus = 'CANCELLED';
        await tx.ownerDecision.update({
          where: {
            organizationId_id: { organizationId: decision.organizationId, id: decision.id },
          },
          data: { status: toStatus },
        });
      }
      await tx.ownerDecisionEvent.create({
        data: {
          organizationId: decision.organizationId,
          decisionId: decision.id,
          action: input.action,
          actorId: context.user.id,
          reason: input.reason ?? null,
          fromStatus,
          toStatus,
          metadataJson: input.completionEvidence
            ? JSON.stringify({ completionEvidence: input.completionEvidence })
            : null,
        },
      });
      const auditAction =
        input.action === 'ISSUE'
          ? OWNER_AUDIT_ACTIONS.decisionIssued
          : input.action === 'ACKNOWLEDGE'
            ? OWNER_AUDIT_ACTIONS.decisionAcknowledged
            : input.action === 'START'
              ? OWNER_AUDIT_ACTIONS.decisionStarted
              : input.action === 'COMPLETE'
                ? OWNER_AUDIT_ACTIONS.decisionCompleted
                : OWNER_AUDIT_ACTIONS.decisionCancelled;
      await recordOwnerAudit(tx, {
        context,
        branchId: decision.branchId,
        action: auditAction,
        entityType: 'owner_decision',
        entityId: decision.id,
        details: { fromStatus, toStatus, reason: input.reason ?? null },
      });
      return decision.id;
    }),
  ).then((id) => getDecision(context, id));
}
