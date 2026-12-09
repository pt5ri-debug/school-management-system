import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import type { AuthContext } from '../security/session';
import type { z } from 'zod';
import type {
  ownerAuthorityGrantSchema,
  ownerAuthorityRevokeSchema,
  ownerApprovalLimitSchema,
  ownerSettingsSchema,
} from './schemas';
import { OWNER_AUDIT_ACTIONS, OWNER_PERMISSIONS } from './constants';
import {
  ensureOwnerCategories,
  ensureOwnerSettings,
  getEnabledCurrency,
  getOwnerGrant,
  ownerError,
  recordOwnerAudit,
  requireOwnerAuthority,
} from './shared';

type GrantInput = z.infer<typeof ownerAuthorityGrantSchema>;
type RevokeInput = z.infer<typeof ownerAuthorityRevokeSchema>;
type SettingsInput = z.infer<typeof ownerSettingsSchema>;
type LimitInput = z.infer<typeof ownerApprovalLimitSchema>;

async function activeGrantCount(organizationId: string) {
  return prisma.ownerAuthorityGrant.count({
    where: { organizationId, isActive: true, revokedAt: null },
  });
}

export async function getOwnerAccess(context: AuthContext) {
  if (!hasPermission(context, OWNER_PERMISSIONS.portalView)) return null;
  const grant = await withSqliteRetry(() =>
    getOwnerGrant(prisma, context.user.organizationId, context.user.id),
  );
  if (!grant?.isActive || grant.revokedAt || !context.allBranches) return null;
  return {
    grant,
    permissions: {
      approvalView: hasPermission(context, OWNER_PERMISSIONS.approvalView),
      approvalCreate: hasPermission(context, OWNER_PERMISSIONS.approvalCreate),
      approvalDecide: hasPermission(context, OWNER_PERMISSIONS.approvalDecide),
      approvalReview: hasPermission(context, OWNER_PERMISSIONS.approvalReview),
      approvalConfidentialView: hasPermission(context, OWNER_PERMISSIONS.approvalConfidentialView),
      approvalExecute: hasPermission(context, OWNER_PERMISSIONS.approvalExecute),
      budgetView: hasPermission(context, OWNER_PERMISSIONS.budgetView),
      budgetManage: hasPermission(context, OWNER_PERMISSIONS.budgetManage),
      decisionView: hasPermission(context, OWNER_PERMISSIONS.decisionView),
      decisionManage: hasPermission(context, OWNER_PERMISSIONS.decisionManage),
      decisionAcknowledge: hasPermission(context, OWNER_PERMISSIONS.decisionAcknowledge),
      delegationView: hasPermission(context, OWNER_PERMISSIONS.delegationView),
      delegationManage: hasPermission(context, OWNER_PERMISSIONS.delegationManage),
      reportView: hasPermission(context, OWNER_PERMISSIONS.reportView),
      settingsManage: hasPermission(context, OWNER_PERMISSIONS.settingsManage),
      authorityManage: hasPermission(context, OWNER_PERMISSIONS.authorityManage),
      oversightView: hasPermission(context, OWNER_PERMISSIONS.oversightView),
    },
  };
}

export async function listOwnerAuthorities(context: AuthContext) {
  if (!hasPermission(context, OWNER_PERMISSIONS.authorityManage)) {
    throw ownerError(403, 'forbidden', 'You cannot view owner authority');
  }
  const count = await withSqliteRetry(() => activeGrantCount(context.user.organizationId));
  if (count > 0) await requireOwnerAuthority(context, OWNER_PERMISSIONS.authorityManage);
  return withSqliteRetry(() =>
    prisma.ownerAuthorityGrant.findMany({
      where: { organizationId: context.user.organizationId },
      include: {
        user: { select: { id: true, nameEn: true, nameAr: true, email: true, allBranches: true } },
        grantedByUser: { select: { id: true, nameEn: true, nameAr: true, email: true } },
        revokedByUser: { select: { id: true, nameEn: true, nameAr: true, email: true } },
      },
      orderBy: { grantedAt: 'desc' },
    }),
  );
}

export async function grantOwnerAuthority(context: AuthContext, input: GrantInput) {
  if (!hasPermission(context, OWNER_PERMISSIONS.authorityManage)) {
    throw ownerError(403, 'forbidden', 'You cannot grant owner authority');
  }
  const count = await withSqliteRetry(() => activeGrantCount(context.user.organizationId));
  if (count > 0) await requireOwnerAuthority(context, OWNER_PERMISSIONS.authorityManage);
  const target = await withSqliteRetry(() =>
    prisma.user.findFirst({
      where: {
        id: input.userId,
        organizationId: context.user.organizationId,
        isActive: true,
        isLocked: false,
      },
    }),
  );
  if (!target) throw ownerError(404, 'user_not_found', 'User was not found');
  if (!target.allBranches) {
    throw ownerError(400, 'owner_scope_required', 'Owner authority requires all-branch access');
  }
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const existing = await tx.ownerAuthorityGrant.findUnique({
        where: {
          organizationId_userId: { organizationId: target.organizationId, userId: target.id },
        },
      });
      if (existing?.isActive && !existing.revokedAt) {
        throw ownerError(409, 'already_granted', 'Owner authority is already active');
      }
      const grant = existing
        ? await tx.ownerAuthorityGrant.update({
            where: {
              organizationId_userId: { organizationId: target.organizationId, userId: target.id },
            },
            data: {
              isActive: true,
              grantedBy: context.user.id,
              grantedAt: new Date(),
              revokedBy: null,
              revokedAt: null,
              revocationReason: null,
              notes: input.notes ?? existing.notes,
            },
          })
        : await tx.ownerAuthorityGrant.create({
            data: {
              organizationId: target.organizationId,
              userId: target.id,
              isActive: true,
              grantedBy: context.user.id,
              notes: input.notes ?? null,
            },
          });
      await recordOwnerAudit(tx, {
        context,
        action: OWNER_AUDIT_ACTIONS.authorityGranted,
        entityType: 'owner_authority_grant',
        entityId: grant.id,
        details: { userId: target.id, notes: input.notes ?? null },
      });
      return grant;
    }),
  );
}

export async function revokeOwnerAuthority(
  context: AuthContext,
  userId: string,
  input: RevokeInput,
) {
  await requireOwnerAuthority(context, OWNER_PERMISSIONS.authorityManage);
  const count = await withSqliteRetry(() => activeGrantCount(context.user.organizationId));
  if (count <= 1)
    throw ownerError(409, 'last_owner', 'The last active owner authority cannot be revoked');
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const grant = await tx.ownerAuthorityGrant.findUnique({
        where: { organizationId_userId: { organizationId: context.user.organizationId, userId } },
      });
      if (!grant || !grant.isActive || grant.revokedAt) {
        throw ownerError(404, 'not_found', 'Active owner authority was not found');
      }
      const updated = await tx.ownerAuthorityGrant.update({
        where: {
          organizationId_userId: { organizationId: grant.organizationId, userId: grant.userId },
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
        action: OWNER_AUDIT_ACTIONS.authorityRevoked,
        entityType: 'owner_authority_grant',
        entityId: updated.id,
        details: { userId, reason: input.reason },
      });
      return updated;
    }),
  );
}

export async function getOwnerSettings(context: AuthContext) {
  await requireOwnerAuthority(context, OWNER_PERMISSIONS.settingsManage);
  return withSqliteRetry(() =>
    ensureOwnerSettings(prisma, context.user.organizationId, context.user.id),
  );
}

export async function updateOwnerSettings(context: AuthContext, input: SettingsInput) {
  await requireOwnerAuthority(context, OWNER_PERMISSIONS.settingsManage);
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      await ensureOwnerSettings(tx, context.user.organizationId, context.user.id);
      const settings = await tx.ownerSetting.update({
        where: { organizationId: context.user.organizationId },
        data: { ...input, updatedBy: context.user.id },
      });
      await recordOwnerAudit(tx, {
        context,
        action: OWNER_AUDIT_ACTIONS.settingsUpdated,
        entityType: 'owner_settings',
        entityId: settings.id,
        details: { ...input },
      });
      return settings;
    }),
  );
}

export async function listOwnerLimits(context: AuthContext) {
  if (
    !hasPermission(context, OWNER_PERMISSIONS.budgetView) &&
    !hasPermission(context, OWNER_PERMISSIONS.settingsManage)
  ) {
    throw ownerError(403, 'forbidden', 'You cannot view approval limits');
  }
  return withSqliteRetry(() =>
    prisma.ownerApprovalLimit.findMany({
      where: { organizationId: context.user.organizationId },
      include: {
        branch: { select: { id: true, code: true, nameEn: true, nameAr: true } },
        category: { select: { id: true, code: true, nameEn: true, nameAr: true } },
        currency: { select: { code: true, nameEn: true, nameAr: true } },
      },
      orderBy: [{ createdAt: 'desc' }],
    }),
  );
}

export async function createOwnerLimit(context: AuthContext, input: LimitInput) {
  await requireOwnerAuthority(context, OWNER_PERMISSIONS.settingsManage);
  await getEnabledCurrency(prisma, context.user.organizationId, input.currencyCode);
  if (input.periodStart && input.periodEnd && input.periodEnd <= input.periodStart) {
    throw ownerError(400, 'invalid_period', 'Limit end must be after its start');
  }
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
      const limit = await tx.ownerApprovalLimit.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: input.branchId ?? null,
          categoryId,
          requestType: input.requestType ?? null,
          currencyCode: input.currencyCode,
          maxAmountMinor: input.maxAmountMinor ?? null,
          periodStart: input.periodStart ?? null,
          periodEnd: input.periodEnd ?? null,
          approverRole: input.approverRole,
          isActive: true,
          createdBy: context.user.id,
        },
      });
      await recordOwnerAudit(tx, {
        context,
        branchId: limit.branchId,
        action: OWNER_AUDIT_ACTIONS.limitCreated,
        entityType: 'owner_approval_limit',
        entityId: limit.id,
        details: { maxAmountMinor: limit.maxAmountMinor, currencyCode: limit.currencyCode },
      });
      return limit;
    }),
  );
}

export async function ensureOwnerConfiguration(context: AuthContext) {
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      await ensureOwnerSettings(tx, context.user.organizationId, context.user.id);
      await ensureOwnerCategories(tx, context.user.organizationId, context.user.id);
    }),
  );
}
