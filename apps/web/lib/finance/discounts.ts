import 'server-only';
import type { Prisma } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import { SECURITY_AUDIT_ACTIONS } from '../security/constants';
import type { AuthContext } from '../security/session';
import { convertToBaseMinor, percentageOfMinor, type FinanceRoundingMode } from './money';
import type { DiscountInput } from './schemas';
import { recalculateInvoice } from './invoices';
import {
  accessibleBranchIds,
  assertStudentInBranch,
  createExchangeRateSnapshot,
  ensureFinanceConfiguration,
  financeError,
  getCurrencyMetadata,
  getOrganization,
  recordFinanceEvent,
  requireBranch,
} from './shared';

function assertView(context: AuthContext): void {
  if (
    !hasPermission(context, 'finance.discount.view') &&
    !hasPermission(context, 'finance.dashboard.view')
  ) {
    throw financeError(403, 'forbidden', 'You cannot view discounts');
  }
}

export async function listDiscounts(
  context: AuthContext,
  filters: { branchId?: string; status?: string; page?: number; pageSize?: number } = {},
) {
  assertView(context);
  const branchIds = await accessibleBranchIds(context);
  const page = filters.page ?? 1;
  const pageSize = filters.pageSize ?? 25;
  const where: Prisma.StudentDiscountWhereInput = {
    organizationId: context.user.organizationId,
    branchId: { in: filters.branchId ? [filters.branchId] : branchIds },
    ...(filters.status ? { status: filters.status } : {}),
  };
  const [items, total] = await Promise.all([
    withSqliteRetry(() =>
      prisma.studentDiscount.findMany({
        where,
        include: {
          student: { include: { personProfile: true } },
          feeItem: true,
          invoice: true,
          branch: true,
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ),
    withSqliteRetry(() => prisma.studentDiscount.count({ where })),
  ]);
  return {
    items: items.map((discount) => ({
      id: discount.id,
      branchNameEn: discount.branch.nameEn,
      branchNameAr: discount.branch.nameAr,
      studentId: discount.studentId,
      studentNameEn: discount.student.personProfile.nameEn,
      studentNameAr: discount.student.personProfile.nameAr,
      feeItemNameEn: discount.feeItem?.nameEn ?? null,
      feeItemNameAr: discount.feeItem?.nameAr ?? null,
      invoiceNumber: discount.invoice?.invoiceNumber ?? null,
      type: discount.type,
      amountMinor: discount.amountMinor,
      basisPoints: discount.basisPoints,
      reason: discount.reason,
      effectiveFrom: discount.effectiveFrom,
      effectiveTo: discount.effectiveTo,
      status: discount.status,
      requestedBy: discount.requestedBy,
      approvedBy: discount.approvedBy,
      approvedAt: discount.approvedAt,
    })),
    pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
  };
}

async function applyInvoiceDiscount(
  tx: Prisma.TransactionClient,
  context: AuthContext,
  discount: {
    id: string;
    studentId: string;
    branchId: string;
    invoiceId: string | null;
    type: string;
    amountMinor: number | null;
    basisPoints: number | null;
    reason: string;
  },
) {
  if (!discount.invoiceId) return;
  const invoice = await tx.invoice.findFirst({
    where: {
      id: discount.invoiceId,
      organizationId: context.user.organizationId,
      branchId: discount.branchId,
      studentId: discount.studentId,
    },
  });
  if (!invoice) throw financeError(404, 'invoice_not_found', 'Invoice was not found');
  if (invoice.status === 'CANCELLED') {
    throw financeError(409, 'invoice_cancelled', 'A cancelled invoice cannot receive a discount');
  }
  if (invoice.status === 'DRAFT') {
    throw financeError(
      409,
      'invoice_draft',
      'Issue the invoice before applying a post-issue discount',
    );
  }
  const requested =
    discount.type === 'FIXED'
      ? (discount.amountMinor ?? 0)
      : percentageOfMinor(invoice.totalMinor, discount.basisPoints ?? 0);
  const amountMinor = Math.min(requested, invoice.balanceMinor);
  if (amountMinor <= 0) {
    throw financeError(400, 'no_balance', 'The invoice has no balance available for a discount');
  }
  const [organization, currencyMeta, baseMeta] = await Promise.all([
    getOrganization(tx, context.user.organizationId),
    getCurrencyMetadata(tx, context.user.organizationId, invoice.currencyCode),
    getOrganization(tx, context.user.organizationId).then((org) =>
      getCurrencyMetadata(tx, context.user.organizationId, org.baseCurrencyCode),
    ),
  ]);
  const snapshot = await createExchangeRateSnapshot(tx, {
    context,
    branchId: discount.branchId,
    currencyCode: invoice.currencyCode,
    effectiveDate: new Date(),
  });
  const baseAmountMinor = convertToBaseMinor({
    amountMinor,
    rate: snapshot.rate,
    transactionPrecision: currencyMeta.precision,
    basePrecision: baseMeta.precision,
    roundingMode: organization.roundingMode as FinanceRoundingMode,
  });
  await tx.invoiceAdjustment.create({
    data: {
      organizationId: context.user.organizationId,
      branchId: discount.branchId,
      invoiceId: invoice.id,
      studentId: discount.studentId,
      type: 'DISCOUNT',
      amountMinor,
      currencyCode: invoice.currencyCode,
      exchangeRateSnapshotId: snapshot.id,
      exchangeRate: snapshot.rate,
      baseCurrencyCode: organization.baseCurrencyCode,
      baseAmountMinor,
      reason: discount.reason,
      status: 'APPLIED',
      requestedBy: context.user.id,
      approvedBy: context.user.id,
      appliedAt: new Date(),
      sourceDiscountId: discount.id,
    },
  });
  await recalculateInvoice(tx, invoice.id);
}

export async function requestDiscount(context: AuthContext, input: DiscountInput) {
  if (!hasPermission(context, 'finance.discount.request')) {
    throw financeError(403, 'forbidden', 'You cannot request discounts');
  }
  await requireBranch(context, input.branchId);
  await assertStudentInBranch(prisma, {
    organizationId: context.user.organizationId,
    branchId: input.branchId,
    studentId: input.studentId,
  });
  if (input.feeItemId) {
    const feeItemId = input.feeItemId;
    const item = await withSqliteRetry(() =>
      prisma.feeItem.findFirst({
        where: { id: feeItemId, organizationId: context.user.organizationId },
      }),
    );
    if (!item) throw financeError(404, 'fee_item_not_found', 'Fee item was not found');
  }
  if (input.invoiceId) {
    const invoiceId = input.invoiceId;
    const invoice = await withSqliteRetry(() =>
      prisma.invoice.findFirst({
        where: {
          id: invoiceId,
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          studentId: input.studentId,
        },
      }),
    );
    if (!invoice) throw financeError(404, 'invoice_not_found', 'Invoice was not found');
  }
  const configuration = await ensureFinanceConfiguration(context, input.branchId);
  const autoApprove = !configuration.requireDiscountApproval;
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const discount = await tx.studentDiscount.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          studentId: input.studentId,
          feeItemId: input.feeItemId ?? null,
          invoiceId: input.invoiceId ?? null,
          type: input.type,
          amountMinor: input.amountMinor ?? null,
          basisPoints: input.basisPoints ?? null,
          reason: input.reason,
          effectiveFrom: input.effectiveFrom,
          effectiveTo: input.effectiveTo ?? null,
          status: autoApprove ? 'APPROVED' : 'REQUESTED',
          requestedBy: context.user.id,
          approvedBy: autoApprove ? context.user.id : null,
          approvedAt: autoApprove ? new Date() : null,
        },
      });
      if (autoApprove) {
        await applyInvoiceDiscount(tx, context, discount);
      }
      await recordFinanceEvent(tx, {
        organizationId: context.user.organizationId,
        branchId: input.branchId,
        entityType: 'StudentDiscount',
        entityId: discount.id,
        action: SECURITY_AUDIT_ACTIONS.financeDiscountRequested,
        toStatus: discount.status,
        actorId: context.user.id,
      });
      return discount;
    }),
  );
}

export async function actOnDiscount(
  context: AuthContext,
  discountId: string,
  action: 'APPROVE' | 'REJECT' | 'CANCEL',
  reason?: string,
) {
  if (!hasPermission(context, 'finance.discount.approve')) {
    throw financeError(403, 'forbidden', 'You cannot approve discounts');
  }
  const branchIds = await accessibleBranchIds(context);
  const discount = await withSqliteRetry(() =>
    prisma.studentDiscount.findFirst({
      where: {
        id: discountId,
        organizationId: context.user.organizationId,
        branchId: { in: branchIds },
      },
    }),
  );
  if (!discount) throw financeError(404, 'discount_not_found', 'Discount was not found');
  if (discount.status !== 'REQUESTED') {
    throw financeError(409, 'invalid_state', 'Only requested discounts can be changed');
  }
  const status = action === 'APPROVE' ? 'APPROVED' : action === 'REJECT' ? 'REJECTED' : 'CANCELLED';
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const updated = await tx.studentDiscount.update({
        where: { id: discount.id },
        data: {
          status,
          approvedBy: action === 'APPROVE' ? context.user.id : null,
          approvedAt: action === 'APPROVE' ? new Date() : null,
          rejectionReason: action === 'REJECT' ? (reason ?? 'Rejected') : null,
        },
      });
      if (action === 'APPROVE') {
        await applyInvoiceDiscount(tx, context, updated);
      }
      await recordFinanceEvent(tx, {
        organizationId: context.user.organizationId,
        branchId: discount.branchId,
        entityType: 'StudentDiscount',
        entityId: discount.id,
        action:
          action === 'APPROVE'
            ? SECURITY_AUDIT_ACTIONS.financeDiscountApproved
            : SECURITY_AUDIT_ACTIONS.financeDiscountRejected,
        fromStatus: discount.status,
        toStatus: status,
        reason: reason ?? null,
        actorId: context.user.id,
      });
      return updated;
    }),
  );
}
