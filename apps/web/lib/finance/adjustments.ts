import 'server-only';
import type { Prisma } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import { SECURITY_AUDIT_ACTIONS } from '../security/constants';
import type { AuthContext } from '../security/session';
import { convertToBaseMinor, type FinanceRoundingMode } from './money';
import type { AdjustmentInput } from './schemas';
import { recalculateInvoice } from './invoices';
import {
  accessibleBranchIds,
  assertInvoiceAccess,
  createExchangeRateSnapshot,
  financeError,
  getCurrencyMetadata,
  getOrganization,
  recordFinanceEvent,
} from './shared';

function assertView(context: AuthContext): void {
  if (
    !hasPermission(context, 'finance.adjustment.view') &&
    !hasPermission(context, 'finance.dashboard.view')
  ) {
    throw financeError(403, 'forbidden', 'You cannot view adjustments');
  }
}

export async function listAdjustments(
  context: AuthContext,
  filters: { branchId?: string; status?: string; page?: number; pageSize?: number } = {},
) {
  assertView(context);
  const branchIds = await accessibleBranchIds(context);
  const page = filters.page ?? 1;
  const pageSize = filters.pageSize ?? 25;
  const where: Prisma.InvoiceAdjustmentWhereInput = {
    organizationId: context.user.organizationId,
    branchId: { in: filters.branchId ? [filters.branchId] : branchIds },
    ...(filters.status ? { status: filters.status } : {}),
  };
  const [items, total] = await Promise.all([
    withSqliteRetry(() =>
      prisma.invoiceAdjustment.findMany({
        where,
        include: {
          invoice: true,
          student: { include: { personProfile: true } },
          branch: true,
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ),
    withSqliteRetry(() => prisma.invoiceAdjustment.count({ where })),
  ]);
  return {
    items: items.map((adjustment) => ({
      id: adjustment.id,
      invoiceId: adjustment.invoiceId,
      invoiceNumber: adjustment.invoice.invoiceNumber,
      studentNameEn: adjustment.student.personProfile.nameEn,
      studentNameAr: adjustment.student.personProfile.nameAr,
      branchNameEn: adjustment.branch.nameEn,
      branchNameAr: adjustment.branch.nameAr,
      type: adjustment.type,
      amountMinor: adjustment.amountMinor,
      currencyCode: adjustment.currencyCode,
      reason: adjustment.reason,
      status: adjustment.status,
      requestedBy: adjustment.requestedBy,
      approvedBy: adjustment.approvedBy,
      appliedAt: adjustment.appliedAt,
    })),
    pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
  };
}

export async function requestAdjustment(context: AuthContext, input: AdjustmentInput) {
  if (!hasPermission(context, 'finance.adjustment.request')) {
    throw financeError(403, 'forbidden', 'You cannot request adjustments');
  }
  const branchIds = await accessibleBranchIds(context);
  const invoice = await assertInvoiceAccess(prisma, {
    organizationId: context.user.organizationId,
    invoiceId: input.invoiceId,
    branchIds,
  });
  if (invoice.status === 'CANCELLED') {
    throw financeError(409, 'invoice_cancelled', 'A cancelled invoice cannot be adjusted');
  }
  if (
    (input.type === 'CREDIT_NOTE' || input.type === 'DISCOUNT') &&
    input.amountMinor > invoice.balanceMinor
  ) {
    throw financeError(400, 'adjustment_exceeds_balance', 'Adjustment exceeds the invoice balance');
  }
  const organization = await getOrganization(prisma, context.user.organizationId);
  const [currencyMeta, baseMeta] = await Promise.all([
    getCurrencyMetadata(prisma, context.user.organizationId, invoice.currencyCode),
    getCurrencyMetadata(prisma, context.user.organizationId, organization.baseCurrencyCode),
  ]);
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const snapshot = await createExchangeRateSnapshot(tx, {
        context,
        branchId: invoice.branchId,
        currencyCode: invoice.currencyCode,
        effectiveDate: new Date(),
      });
      const baseAmountMinor = convertToBaseMinor({
        amountMinor: input.amountMinor,
        rate: snapshot.rate,
        transactionPrecision: currencyMeta.precision,
        basePrecision: baseMeta.precision,
        roundingMode: organization.roundingMode as FinanceRoundingMode,
      });
      const adjustment = await tx.invoiceAdjustment.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: invoice.branchId,
          invoiceId: invoice.id,
          studentId: invoice.studentId,
          type: input.type,
          amountMinor: input.amountMinor,
          currencyCode: invoice.currencyCode,
          exchangeRateSnapshotId: snapshot.id,
          exchangeRate: snapshot.rate,
          baseCurrencyCode: organization.baseCurrencyCode,
          baseAmountMinor,
          reason: input.reason,
          status: 'REQUESTED',
          requestedBy: context.user.id,
        },
      });
      await recordFinanceEvent(tx, {
        organizationId: context.user.organizationId,
        branchId: invoice.branchId,
        entityType: 'InvoiceAdjustment',
        entityId: adjustment.id,
        action: SECURITY_AUDIT_ACTIONS.financeAdjustmentRequested,
        toStatus: adjustment.status,
        actorId: context.user.id,
      });
      return adjustment;
    }),
  );
}

export async function actOnAdjustment(
  context: AuthContext,
  adjustmentId: string,
  action: 'APPROVE' | 'REJECT' | 'APPLY' | 'CANCEL',
  reason?: string,
) {
  const permission =
    action === 'APPROVE' || action === 'APPLY' || action === 'REJECT'
      ? 'finance.adjustment.approve'
      : 'finance.adjustment.request';
  if (!hasPermission(context, permission)) {
    throw financeError(403, 'forbidden', 'You cannot approve or apply adjustments');
  }
  const branchIds = await accessibleBranchIds(context);
  const adjustment = await withSqliteRetry(() =>
    prisma.invoiceAdjustment.findFirst({
      where: {
        id: adjustmentId,
        organizationId: context.user.organizationId,
        branchId: { in: branchIds },
      },
      include: { invoice: true },
    }),
  );
  if (!adjustment) throw financeError(404, 'adjustment_not_found', 'Adjustment was not found');

  let status: string;
  if (action === 'APPROVE') {
    if (adjustment.status !== 'REQUESTED')
      throw financeError(409, 'invalid_state', 'Adjustment is not requested');
    status = 'APPROVED';
  } else if (action === 'REJECT') {
    if (adjustment.status !== 'REQUESTED')
      throw financeError(409, 'invalid_state', 'Adjustment is not requested');
    status = 'REJECTED';
  } else if (action === 'CANCEL') {
    if (!['REQUESTED', 'APPROVED'].includes(adjustment.status)) {
      throw financeError(409, 'invalid_state', 'Adjustment cannot be cancelled');
    }
    status = 'CANCELLED';
  } else {
    if (adjustment.status !== 'APPROVED')
      throw financeError(409, 'invalid_state', 'Adjustment is not approved');
    status = 'APPLIED';
    if (
      (adjustment.type === 'CREDIT_NOTE' || adjustment.type === 'DISCOUNT') &&
      adjustment.amountMinor > adjustment.invoice.balanceMinor
    ) {
      throw financeError(
        400,
        'adjustment_exceeds_balance',
        'Adjustment exceeds the invoice balance',
      );
    }
  }

  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const updated = await tx.invoiceAdjustment.update({
        where: { id: adjustment.id },
        data: {
          status,
          ...(action === 'APPROVE' || action === 'APPLY' ? { approvedBy: context.user.id } : {}),
          ...(action === 'APPLY' ? { appliedAt: new Date() } : {}),
          ...(action === 'REJECT' ? { rejectionReason: reason ?? 'Rejected' } : {}),
        },
      });
      if (action === 'APPLY') {
        await recalculateInvoice(tx, adjustment.invoiceId);
      }
      await recordFinanceEvent(tx, {
        organizationId: context.user.organizationId,
        branchId: adjustment.branchId,
        entityType: 'InvoiceAdjustment',
        entityId: adjustment.id,
        action:
          action === 'APPLY'
            ? SECURITY_AUDIT_ACTIONS.financeAdjustmentApplied
            : action === 'REJECT'
              ? SECURITY_AUDIT_ACTIONS.financeAdjustmentRejected
              : SECURITY_AUDIT_ACTIONS.financeAdjustmentRequested,
        fromStatus: adjustment.status,
        toStatus: status,
        reason: reason ?? null,
        actorId: context.user.id,
      });
      return updated;
    }),
  );
}
