import 'server-only';
import type { z } from 'zod';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import type { AuthContext } from '../security/session';
import { TRANSPORTATION_AUDIT_ACTIONS, TRANSPORTATION_PERMISSIONS } from './constants';
import type { chargeActionSchema, chargeSchema, feeRuleSchema } from './schemas';
import {
  accessibleBranchIds,
  dateOnly,
  recordTransportationAudit,
  requireBranch,
  transportationError,
} from './shared';

type FeeRuleInput = z.infer<typeof feeRuleSchema>;
type ChargeInput = z.infer<typeof chargeSchema>;
type ChargeActionInput = z.infer<typeof chargeActionSchema>;

function assertManage(context: AuthContext) {
  if (!hasPermission(context, TRANSPORTATION_PERMISSIONS.financeManage)) {
    throw transportationError(403, 'forbidden', 'You cannot manage transportation fees');
  }
}

export async function listFeeRules(
  context: AuthContext,
  query: { branchId?: string; academicYearId?: string; routeId?: string } = {},
) {
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  return withSqliteRetry(() =>
    prisma.transportationFeeRule.findMany({
      where: {
        organizationId: context.user.organizationId,
        branchId: { in: branchIds },
        ...(query.academicYearId ? { academicYearId: query.academicYearId } : {}),
        ...(query.routeId ? { routeId: query.routeId } : {}),
      },
      include: { branch: true, academicYear: true, route: true },
      orderBy: [{ isActive: 'desc' }, { createdAt: 'desc' }],
    }),
  );
}

export async function createFeeRule(context: AuthContext, input: FeeRuleInput) {
  assertManage(context);
  await requireBranch(context, input.branchId);
  const year = await withSqliteRetry(() =>
    prisma.academicYear.findFirst({
      where: { id: input.academicYearId, organizationId: context.user.organizationId },
    }),
  );
  if (!year)
    throw transportationError(404, 'academic_year_not_found', 'Academic year was not found');
  if (input.routeId) {
    const route = await withSqliteRetry(() =>
      prisma.transportationRoute.findFirst({
        where: {
          id: input.routeId!,
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          academicYearId: input.academicYearId,
        },
      }),
    );
    if (!route) throw transportationError(404, 'route_not_found', 'Route was not found');
  }
  if (input.effectiveFrom && input.effectiveTo && input.effectiveTo <= input.effectiveFrom) {
    throw transportationError(400, 'invalid_effective_period', 'Effective end must be after start');
  }
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const rule = await tx.transportationFeeRule.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          academicYearId: input.academicYearId,
          routeId: input.routeId ?? null,
          servicePeriod: input.servicePeriod,
          billingCycle: input.billingCycle,
          amountMinor: input.amountMinor,
          currencyCode: input.currencyCode,
          descriptionEn: input.descriptionEn ?? null,
          descriptionAr: input.descriptionAr ?? null,
          isActive: input.isActive ?? true,
          effectiveFrom: input.effectiveFrom ?? null,
          effectiveTo: input.effectiveTo ?? null,
          createdBy: context.user.id,
        },
      });
      await recordTransportationAudit(tx, {
        context,
        branchId: rule.branchId,
        action: TRANSPORTATION_AUDIT_ACTIONS.chargeCreated,
        entityType: 'transportation_fee_rule',
        entityId: rule.id,
        details: { amountMinor: rule.amountMinor, currencyCode: rule.currencyCode },
      });
      return rule;
    }),
  );
}

export async function listCharges(
  context: AuthContext,
  query: { branchId?: string; status?: string; subscriptionId?: string } = {},
) {
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  return withSqliteRetry(() =>
    prisma.transportationCharge.findMany({
      where: {
        organizationId: context.user.organizationId,
        branchId: { in: branchIds },
        ...(query.status ? { status: query.status } : {}),
        ...(query.subscriptionId ? { subscriptionId: query.subscriptionId } : {}),
      },
      include: {
        branch: true,
        subscription: {
          include: {
            student: { include: { personProfile: true } },
            route: true,
            academicYear: true,
          },
        },
        invoice: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 300,
    }),
  );
}

async function resolveFeeRule(
  context: AuthContext,
  input: {
    branchId: string;
    academicYearId: string;
    routeId: string;
    servicePeriod: string;
    billingCycle: string;
    serviceDate: Date;
  },
) {
  const rules = await withSqliteRetry(() =>
    prisma.transportationFeeRule.findMany({
      where: {
        organizationId: context.user.organizationId,
        branchId: input.branchId,
        academicYearId: input.academicYearId,
        billingCycle: input.billingCycle,
        isActive: true,
        OR: [{ routeId: input.routeId }, { routeId: null }],
        servicePeriod: { in: ['BOTH', input.servicePeriod] },
        AND: [
          { OR: [{ effectiveFrom: null }, { effectiveFrom: { lte: input.serviceDate } }] },
          { OR: [{ effectiveTo: null }, { effectiveTo: { gte: input.serviceDate } }] },
        ],
      },
      orderBy: [{ routeId: 'desc' }, { createdAt: 'desc' }],
    }),
  );
  return rules[0] ?? null;
}

export async function createCharge(context: AuthContext, input: ChargeInput) {
  assertManage(context);
  const subscription = await withSqliteRetry(() =>
    prisma.transportationSubscription.findFirst({
      where: { id: input.subscriptionId, organizationId: context.user.organizationId },
      include: { route: true },
    }),
  );
  if (!subscription) {
    throw transportationError(
      404,
      'subscription_not_found',
      'Transportation subscription was not found',
    );
  }
  await requireBranch(context, subscription.branchId);
  if (subscription.status !== 'ACTIVE') {
    throw transportationError(
      409,
      'subscription_not_active',
      'Only an active subscription can be charged',
    );
  }
  const rule = await resolveFeeRule(context, {
    branchId: subscription.branchId,
    academicYearId: subscription.academicYearId,
    routeId: subscription.routeId,
    servicePeriod: subscription.servicePeriod,
    billingCycle: input.billingCycle,
    serviceDate: dateOnly(new Date()),
  });
  if (!rule) {
    throw transportationError(
      409,
      'transportation_fee_rule_missing',
      'No active fee rule matches this subscription',
    );
  }
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const charge = await tx.transportationCharge.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: subscription.branchId,
          subscriptionId: subscription.id,
          periodKey: input.periodKey,
          billingCycle: input.billingCycle,
          amountMinor: rule.amountMinor,
          currencyCode: rule.currencyCode,
          status: 'PENDING_APPROVAL',
          createdBy: context.user.id,
        },
      });
      await recordTransportationAudit(tx, {
        context,
        branchId: charge.branchId,
        action: TRANSPORTATION_AUDIT_ACTIONS.chargeCreated,
        entityType: 'transportation_charge',
        entityId: charge.id,
        details: {
          subscriptionId: subscription.id,
          periodKey: input.periodKey,
          amountMinor: charge.amountMinor,
        },
      });
      return charge;
    }),
  );
}

export async function actOnCharge(
  context: AuthContext,
  chargeId: string,
  input: ChargeActionInput,
) {
  assertManage(context);
  const charge = await withSqliteRetry(() =>
    prisma.transportationCharge.findFirst({
      where: { id: chargeId, organizationId: context.user.organizationId },
      include: {
        subscription: {
          include: { student: { include: { personProfile: true } }, route: true },
        },
      },
    }),
  );
  if (!charge)
    throw transportationError(404, 'charge_not_found', 'Transportation charge was not found');
  await requireBranch(context, charge.branchId);
  if (charge.status !== 'PENDING_APPROVAL') {
    throw transportationError(409, 'charge_not_pending', 'Only a pending charge can be decided');
  }
  if (input.action === 'REJECT') {
    if (!input.reason)
      throw transportationError(400, 'rejection_reason_required', 'A rejection reason is required');
    return withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const updated = await tx.transportationCharge.update({
          where: { id: charge.id },
          data: {
            status: 'REJECTED',
            rejectionReason: input.reason,
            approvedBy: context.user.id,
            approvedAt: new Date(),
          },
        });
        await recordTransportationAudit(tx, {
          context,
          branchId: charge.branchId,
          action: TRANSPORTATION_AUDIT_ACTIONS.chargeRejected,
          entityType: 'transportation_charge',
          entityId: charge.id,
          details: { reason: input.reason },
        });
        return updated;
      }),
    );
  }

  const { createTransportationChargeInvoice } = await import('../finance/invoices');
  try {
    const invoice = await createTransportationChargeInvoice(context, {
      chargeId: charge.id,
      branchId: charge.branchId,
      academicYearId: charge.subscription.academicYearId,
      studentId: charge.subscription.studentId,
      amountMinor: charge.amountMinor,
      currencyCode: charge.currencyCode,
      descriptionEn: `Transportation ${charge.subscription.route.nameEn} (${charge.periodKey})`,
      descriptionAr: `النقل ${charge.subscription.route.nameAr} (${charge.periodKey})`,
    });
    return withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const updated = await tx.transportationCharge.update({
          where: { id: charge.id },
          data: {
            status: 'INVOICED',
            invoiceId: invoice.id,
            approvedBy: context.user.id,
            approvedAt: new Date(),
          },
        });
        await recordTransportationAudit(tx, {
          context,
          branchId: charge.branchId,
          action: TRANSPORTATION_AUDIT_ACTIONS.chargeInvoiced,
          entityType: 'transportation_charge',
          entityId: charge.id,
          details: { invoiceId: invoice.id },
        });
        return updated;
      }),
    );
  } catch (error) {
    await withSqliteRetry(() =>
      prisma.transportationCharge.update({
        where: { id: charge.id },
        data: { status: 'FAILED', rejectionReason: 'Finance invoice generation failed' },
      }),
    );
    throw error;
  }
}
