import 'server-only';
import type { Prisma } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import type { AuthContext } from '../security/session';
import type { z } from 'zod';
import type { ownerDelegationCreateSchema, ownerDelegationRevokeSchema } from './schemas';
import { OWNER_AUDIT_ACTIONS, OWNER_PERMISSIONS } from './constants';
import {
  getEnabledCurrency,
  ownerBranchIds,
  ownerError,
  recordOwnerAudit,
  requireOwnerAuthority,
  requireOwnerBranch,
} from './shared';

type DelegationCreateInput = z.infer<typeof ownerDelegationCreateSchema>;
type DelegationRevokeInput = z.infer<typeof ownerDelegationRevokeSchema>;

async function assertDelegateCanDecide(context: AuthContext, delegateUserId: string) {
  const delegate = await prisma.user.findFirst({
    where: {
      id: delegateUserId,
      organizationId: context.user.organizationId,
      isActive: true,
      isLocked: false,
    },
    include: {
      roles: {
        include: { role: { include: { rolePermissions: { include: { permission: true } } } } },
      },
    },
  });
  if (!delegate) throw ownerError(404, 'delegate_not_found', 'Delegate user was not found');
  const hasDecide = delegate.roles.some((userRole) =>
    userRole.role.rolePermissions.some(
      (rolePermission) => rolePermission.permission.code === OWNER_PERMISSIONS.approvalDecide,
    ),
  );
  if (!hasDecide) {
    throw ownerError(
      400,
      'delegate_permission_required',
      'The delegate needs approval decision permission',
    );
  }
  return delegate;
}

export async function createDelegation(context: AuthContext, input: DelegationCreateInput) {
  await requireOwnerAuthority(context, OWNER_PERMISSIONS.delegationManage);
  if (input.delegateUserId === context.user.id) {
    throw ownerError(400, 'self_delegation', 'An owner cannot delegate to themselves');
  }
  if (input.endsAt.getTime() <= input.startsAt.getTime()) {
    throw ownerError(400, 'invalid_dates', 'Delegation end must be after its start');
  }
  if (input.branchId) await requireOwnerBranch(context, input.branchId);
  if (input.allBranches && input.branchId) {
    throw ownerError(
      400,
      'scope_conflict',
      'A delegation cannot be all-branch and branch-specific',
    );
  }
  if (input.currencyCode) {
    await getEnabledCurrency(prisma, context.user.organizationId, input.currencyCode);
  }
  await assertDelegateCanDecide(context, input.delegateUserId);

  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      let categoryId: string | null = null;
      if (input.categoryCode) {
        const category = await tx.ownerApprovalCategory.findUnique({
          where: {
            organizationId_code: {
              organizationId: context.user.organizationId,
              code: input.categoryCode,
            },
          },
        });
        if (!category)
          throw ownerError(404, 'category_not_found', 'Approval category was not found');
        categoryId = category.id;
      }
      const overlap = await tx.ownerDelegation.findFirst({
        where: {
          organizationId: context.user.organizationId,
          delegateUserId: input.delegateUserId,
          categoryId,
          requestType: input.requestType ?? null,
          branchId: input.branchId ?? null,
          allBranches: input.allBranches,
          isActive: true,
          revokedAt: null,
          startsAt: { lt: input.endsAt },
          endsAt: { gt: input.startsAt },
        },
      });
      if (overlap)
        throw ownerError(409, 'delegation_overlap', 'An overlapping delegation already exists');
      const delegation = await tx.ownerDelegation.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: input.branchId ?? null,
          allBranches: input.allBranches,
          categoryId,
          requestType: input.requestType ?? null,
          delegatorUserId: context.user.id,
          delegateUserId: input.delegateUserId,
          maxAmountMinor: input.maxAmountMinor ?? null,
          currencyCode: input.currencyCode ?? null,
          startsAt: input.startsAt,
          endsAt: input.endsAt,
          isActive: true,
          notes: input.notes ?? null,
          createdBy: context.user.id,
        },
        include: {
          category: true,
          branch: { select: { id: true, code: true, nameEn: true, nameAr: true } },
          delegate: { select: { id: true, nameEn: true, nameAr: true, email: true } },
          delegator: { select: { id: true, nameEn: true, nameAr: true, email: true } },
        },
      });
      await recordOwnerAudit(tx, {
        context,
        branchId: delegation.branchId,
        action: OWNER_AUDIT_ACTIONS.delegationCreated,
        entityType: 'owner_delegation',
        entityId: delegation.id,
        details: {
          delegateUserId: delegation.delegateUserId,
          categoryId,
          maxAmountMinor: delegation.maxAmountMinor,
          startsAt: delegation.startsAt.toISOString(),
          endsAt: delegation.endsAt.toISOString(),
        },
      });
      return delegation;
    }),
  );
}

export async function listDelegations(
  context: AuthContext,
  filters: { page: number; pageSize: number; activeOnly?: boolean; branchId?: string },
) {
  if (
    !hasPermission(context, OWNER_PERMISSIONS.delegationView) &&
    !hasPermission(context, OWNER_PERMISSIONS.oversightView)
  ) {
    throw ownerError(403, 'forbidden', 'You cannot view delegations');
  }
  const branches = await ownerBranchIds(context);
  const where: Prisma.OwnerDelegationWhereInput = {
    organizationId: context.user.organizationId,
    ...(filters.branchId
      ? { OR: [{ branchId: filters.branchId }, { allBranches: true }] }
      : { OR: [{ branchId: { in: branches } }, { branchId: null }, { allBranches: true }] }),
    ...(filters.activeOnly ? { isActive: true, revokedAt: null, endsAt: { gt: new Date() } } : {}),
  };
  const [total, items] = await Promise.all([
    withSqliteRetry(() => prisma.ownerDelegation.count({ where })),
    withSqliteRetry(() =>
      prisma.ownerDelegation.findMany({
        where,
        include: {
          category: true,
          branch: { select: { id: true, code: true, nameEn: true, nameAr: true } },
          delegate: { select: { id: true, nameEn: true, nameAr: true, email: true } },
          delegator: { select: { id: true, nameEn: true, nameAr: true, email: true } },
          revokedByUser: { select: { id: true, nameEn: true, nameAr: true } },
        },
        orderBy: [{ createdAt: 'desc' }],
        skip: (filters.page - 1) * filters.pageSize,
        take: filters.pageSize,
      }),
    ),
  ]);
  return {
    items,
    meta: {
      total,
      page: filters.page,
      pageSize: filters.pageSize,
      pageCount: Math.ceil(total / filters.pageSize),
    },
  };
}

export async function revokeDelegation(
  context: AuthContext,
  delegationId: string,
  input: DelegationRevokeInput,
) {
  await requireOwnerAuthority(context, OWNER_PERMISSIONS.delegationManage);
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const delegation = await tx.ownerDelegation.findFirst({
        where: { id: delegationId, organizationId: context.user.organizationId },
      });
      if (!delegation) throw ownerError(404, 'not_found', 'Delegation was not found');
      if (delegation.branchId) await requireOwnerBranch(context, delegation.branchId);
      if (!delegation.isActive || delegation.revokedAt) {
        throw ownerError(409, 'already_revoked', 'The delegation is already revoked');
      }
      const updated = await tx.ownerDelegation.update({
        where: {
          organizationId_id: { organizationId: delegation.organizationId, id: delegation.id },
        },
        data: {
          isActive: false,
          revokedAt: new Date(),
          revokedBy: context.user.id,
          revocationReason: input.reason,
        },
      });
      await recordOwnerAudit(tx, {
        context,
        branchId: updated.branchId,
        action: OWNER_AUDIT_ACTIONS.delegationRevoked,
        entityType: 'owner_delegation',
        entityId: updated.id,
        details: { reason: input.reason },
      });
      return updated;
    }),
  );
}

export async function getDelegation(context: AuthContext, delegationId: string) {
  if (!hasPermission(context, OWNER_PERMISSIONS.delegationView)) {
    throw ownerError(403, 'forbidden', 'You cannot view delegations');
  }
  const delegation = await withSqliteRetry(() =>
    prisma.ownerDelegation.findFirst({
      where: { id: delegationId, organizationId: context.user.organizationId },
      include: {
        category: true,
        branch: true,
        delegate: { select: { id: true, nameEn: true, nameAr: true, email: true } },
        delegator: { select: { id: true, nameEn: true, nameAr: true, email: true } },
        revokedByUser: { select: { id: true, nameEn: true, nameAr: true } },
      },
    }),
  );
  if (!delegation) throw ownerError(404, 'not_found', 'Delegation was not found');
  if (delegation.branchId) await requireOwnerBranch(context, delegation.branchId);
  return delegation;
}
