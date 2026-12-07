import 'server-only';
import type { Prisma } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import { SECURITY_AUDIT_ACTIONS } from '../security/constants';
import type { AuthContext } from '../security/session';
import { convertToBaseMinor, type FinanceRoundingMode } from './money';
import type { RefundInput } from './schemas';
import { recalculateInvoice } from './invoices';
import {
  accessibleBranchIds,
  assertStudentInBranch,
  createExchangeRateSnapshot,
  ensureFinanceConfiguration,
  financeError,
  getCurrencyMetadata,
  getOrganization,
  nextDocumentNumber,
  recordFinanceEvent,
  requireBranch,
} from './shared';

function assertView(context: AuthContext): void {
  if (
    !hasPermission(context, 'finance.refund.view') &&
    !hasPermission(context, 'finance.dashboard.view')
  ) {
    throw financeError(403, 'forbidden', 'You cannot view refunds');
  }
}

export async function listRefunds(
  context: AuthContext,
  filters: { branchId?: string; status?: string; page?: number; pageSize?: number } = {},
) {
  assertView(context);
  const branchIds = await accessibleBranchIds(context);
  const page = filters.page ?? 1;
  const pageSize = filters.pageSize ?? 25;
  const where: Prisma.RefundWhereInput = {
    organizationId: context.user.organizationId,
    branchId: { in: filters.branchId ? [filters.branchId] : branchIds },
    ...(filters.status ? { status: filters.status } : {}),
  };
  const [items, total] = await Promise.all([
    withSqliteRetry(() =>
      prisma.refund.findMany({
        where,
        include: {
          student: { include: { personProfile: true } },
          branch: true,
          payment: true,
          invoice: true,
          paymentMethod: true,
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ),
    withSqliteRetry(() => prisma.refund.count({ where })),
  ]);
  return {
    items: items.map((refund) => ({
      id: refund.id,
      refundNumber: refund.refundNumber,
      branchNameEn: refund.branch.nameEn,
      branchNameAr: refund.branch.nameAr,
      studentId: refund.studentId,
      studentNameEn: refund.student.personProfile.nameEn,
      studentNameAr: refund.student.personProfile.nameAr,
      paymentReceiptNumber: refund.payment?.receiptNumber ?? null,
      invoiceNumber: refund.invoice?.invoiceNumber ?? null,
      amountMinor: refund.amountMinor,
      currencyCode: refund.currencyCode,
      reason: refund.reason,
      status: refund.status,
      requestedBy: refund.requestedBy,
      approvedBy: refund.approvedBy,
      approvedAt: refund.approvedAt,
      executedBy: refund.executedBy,
      executedAt: refund.executedAt,
    })),
    pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
  };
}

export async function requestRefund(context: AuthContext, input: RefundInput) {
  if (!hasPermission(context, 'finance.refund.request')) {
    throw financeError(403, 'forbidden', 'You cannot request refunds');
  }
  await requireBranch(context, input.branchId);
  await assertStudentInBranch(prisma, {
    organizationId: context.user.organizationId,
    branchId: input.branchId,
    studentId: input.studentId,
  });
  const [configuration, organization] = await Promise.all([
    ensureFinanceConfiguration(context, input.branchId),
    getOrganization(prisma, context.user.organizationId),
  ]);
  const currencyMeta = await getCurrencyMetadata(
    prisma,
    context.user.organizationId,
    input.currencyCode,
  );
  const baseMeta = await getCurrencyMetadata(
    prisma,
    context.user.organizationId,
    organization.baseCurrencyCode,
  );

  if (input.paymentId) {
    const paymentId = input.paymentId;
    const payment = await withSqliteRetry(() =>
      prisma.payment.findFirst({
        where: {
          id: paymentId,
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          studentId: input.studentId,
          status: 'CONFIRMED',
        },
      }),
    );
    if (!payment) throw financeError(404, 'payment_not_found', 'Payment was not found');
    if (payment.currencyCode !== input.currencyCode) {
      throw financeError(400, 'currency_mismatch', 'Refund currency must match the payment');
    }
    const reservedResult = await withSqliteRetry(() =>
      prisma.refund.aggregate({
        where: {
          organizationId: context.user.organizationId,
          paymentId,
          status: { notIn: ['REJECTED', 'CANCELLED'] },
        },
        _sum: { amountMinor: true },
      }),
    );
    const reserved = reservedResult._sum.amountMinor ?? 0;
    if (input.amountMinor + reserved > payment.amountMinor) {
      throw financeError(
        400,
        'refund_exceeds_payment',
        'Refund exceeds the available payment amount',
      );
    }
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
    if (invoice.currencyCode !== input.currencyCode) {
      throw financeError(400, 'currency_mismatch', 'Refund currency must match the invoice');
    }
    const reservedResult = await withSqliteRetry(() =>
      prisma.refund.aggregate({
        where: {
          organizationId: context.user.organizationId,
          invoiceId,
          status: { notIn: ['REJECTED', 'CANCELLED'] },
        },
        _sum: { amountMinor: true },
      }),
    );
    const reserved = reservedResult._sum.amountMinor ?? 0;
    if (input.amountMinor + reserved > invoice.paidMinor) {
      throw financeError(400, 'refund_exceeds_paid', 'Refund exceeds confirmed payments');
    }
  }
  if (!input.paymentId && !input.invoiceId) {
    const payments = await withSqliteRetry(() =>
      prisma.payment.findMany({
        where: {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          studentId: input.studentId,
          currencyCode: input.currencyCode,
          status: 'CONFIRMED',
        },
        select: { unallocatedMinor: true },
      }),
    );
    const available = payments.reduce((sum, payment) => sum + payment.unallocatedMinor, 0);
    const reserved = await withSqliteRetry(() =>
      prisma.refund.aggregate({
        where: {
          organizationId: context.user.organizationId,
          studentId: input.studentId,
          paymentId: null,
          currencyCode: input.currencyCode,
          status: { in: ['REQUESTED', 'APPROVED', 'EXECUTED'] },
        },
        _sum: { amountMinor: true },
      }),
    );
    if (input.amountMinor + (reserved._sum.amountMinor ?? 0) > available) {
      throw financeError(400, 'refund_exceeds_advance', 'Refund exceeds available advance credit');
    }
  }

  const autoApprove = !configuration.requireRefundApproval;
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const snapshot = await createExchangeRateSnapshot(tx, {
        context,
        branchId: input.branchId,
        currencyCode: input.currencyCode,
        effectiveDate: new Date(),
      });
      const baseAmountMinor = convertToBaseMinor({
        amountMinor: input.amountMinor,
        rate: snapshot.rate,
        transactionPrecision: currencyMeta.precision,
        basePrecision: baseMeta.precision,
        roundingMode: organization.roundingMode as FinanceRoundingMode,
      });
      const refundNumber = await nextDocumentNumber(tx, {
        organizationId: context.user.organizationId,
        branchId: input.branchId,
        documentType: 'REFUND',
        prefix: configuration.refundPrefix,
        padding: configuration.documentPadding,
      });
      const refund = await tx.refund.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          studentId: input.studentId,
          paymentId: input.paymentId ?? null,
          invoiceId: input.invoiceId ?? null,
          refundNumber,
          amountMinor: input.amountMinor,
          currencyCode: input.currencyCode,
          exchangeRateSnapshotId: snapshot.id,
          exchangeRate: snapshot.rate,
          baseCurrencyCode: organization.baseCurrencyCode,
          baseAmountMinor,
          paymentMethodId: input.paymentMethodId ?? null,
          reason: input.reason,
          status: autoApprove ? 'APPROVED' : 'REQUESTED',
          requestedBy: context.user.id,
          approvedBy: autoApprove ? context.user.id : null,
          approvedAt: autoApprove ? new Date() : null,
        },
      });
      await recordFinanceEvent(tx, {
        organizationId: context.user.organizationId,
        branchId: input.branchId,
        entityType: 'Refund',
        entityId: refund.id,
        action: SECURITY_AUDIT_ACTIONS.financeRefundRequested,
        toStatus: refund.status,
        actorId: context.user.id,
      });
      return refund;
    }),
  );
}

async function createRefundAdjustment(
  tx: Prisma.TransactionClient,
  context: AuthContext,
  refund: {
    id: string;
    branchId: string;
    studentId: string;
    invoiceId: string | null;
    amountMinor: number;
    currencyCode: string;
    reason: string;
  },
) {
  if (!refund.invoiceId) return;
  const invoice = await tx.invoice.findFirstOrThrow({
    where: { id: refund.invoiceId, organizationId: context.user.organizationId },
  });
  const organization = await getOrganization(tx, context.user.organizationId);
  const [currencyMeta, baseMeta] = await Promise.all([
    getCurrencyMetadata(tx, context.user.organizationId, refund.currencyCode),
    getCurrencyMetadata(tx, context.user.organizationId, organization.baseCurrencyCode),
  ]);
  const snapshot = await createExchangeRateSnapshot(tx, {
    context,
    branchId: refund.branchId,
    currencyCode: refund.currencyCode,
    effectiveDate: new Date(),
  });
  const baseAmountMinor = convertToBaseMinor({
    amountMinor: refund.amountMinor,
    rate: snapshot.rate,
    transactionPrecision: currencyMeta.precision,
    basePrecision: baseMeta.precision,
    roundingMode: organization.roundingMode as FinanceRoundingMode,
  });
  await tx.invoiceAdjustment.create({
    data: {
      organizationId: context.user.organizationId,
      branchId: refund.branchId,
      invoiceId: invoice.id,
      studentId: refund.studentId,
      type: 'REFUND',
      amountMinor: refund.amountMinor,
      currencyCode: refund.currencyCode,
      exchangeRateSnapshotId: snapshot.id,
      exchangeRate: snapshot.rate,
      baseCurrencyCode: organization.baseCurrencyCode,
      baseAmountMinor,
      reason: refund.reason,
      status: 'APPLIED',
      requestedBy: context.user.id,
      approvedBy: context.user.id,
      appliedAt: new Date(),
      refundId: refund.id,
    },
  });
  await recalculateInvoice(tx, invoice.id);
}

export async function actOnRefund(
  context: AuthContext,
  refundId: string,
  action: 'APPROVE' | 'REJECT' | 'EXECUTE' | 'CANCEL',
  reason?: string,
) {
  const permission =
    action === 'APPROVE' || action === 'REJECT'
      ? 'finance.refund.approve'
      : action === 'EXECUTE'
        ? 'finance.refund.execute'
        : 'finance.refund.request';
  if (!hasPermission(context, permission)) {
    throw financeError(403, 'forbidden', 'You cannot perform this refund action');
  }
  const branchIds = await accessibleBranchIds(context);
  const refund = await withSqliteRetry(() =>
    prisma.refund.findFirst({
      where: {
        id: refundId,
        organizationId: context.user.organizationId,
        branchId: { in: branchIds },
      },
    }),
  );
  if (!refund) throw financeError(404, 'refund_not_found', 'Refund was not found');

  let status: string;
  if (action === 'APPROVE') {
    if (refund.status !== 'REQUESTED')
      throw financeError(409, 'invalid_state', 'Refund is not requested');
    status = 'APPROVED';
  } else if (action === 'REJECT') {
    if (refund.status !== 'REQUESTED')
      throw financeError(409, 'invalid_state', 'Refund is not requested');
    status = 'REJECTED';
  } else if (action === 'CANCEL') {
    if (!['REQUESTED', 'APPROVED'].includes(refund.status)) {
      throw financeError(409, 'invalid_state', 'Refund cannot be cancelled');
    }
    status = 'CANCELLED';
  } else {
    if (refund.status !== 'APPROVED')
      throw financeError(409, 'invalid_state', 'Refund is not approved');
    status = 'EXECUTED';
  }

  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const updated = await tx.refund.update({
        where: { id: refund.id },
        data: {
          status,
          ...(action === 'APPROVE' ? { approvedBy: context.user.id, approvedAt: new Date() } : {}),
          ...(action === 'REJECT'
            ? { approvedBy: context.user.id, rejectionReason: reason ?? 'Rejected' }
            : {}),
          ...(action === 'EXECUTE' ? { executedBy: context.user.id, executedAt: new Date() } : {}),
        },
      });
      if (action === 'EXECUTE') {
        await createRefundAdjustment(tx, context, updated);
      }
      await recordFinanceEvent(tx, {
        organizationId: context.user.organizationId,
        branchId: refund.branchId,
        entityType: 'Refund',
        entityId: refund.id,
        action:
          action === 'EXECUTE'
            ? SECURITY_AUDIT_ACTIONS.financeRefundExecuted
            : action === 'APPROVE'
              ? SECURITY_AUDIT_ACTIONS.financeRefundApproved
              : SECURITY_AUDIT_ACTIONS.financeRefundRejected,
        fromStatus: refund.status,
        toStatus: status,
        reason: reason ?? null,
        actorId: context.user.id,
      });
      return updated;
    }),
  );
}
