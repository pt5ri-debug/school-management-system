import 'server-only';
import type { Prisma } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import { SECURITY_AUDIT_ACTIONS } from '../security/constants';
import type { AuthContext } from '../security/session';
import { notifyStudentWorkflow } from '../communications/workflow';
import { convertToBaseMinor, type FinanceRoundingMode } from './money';
import type { PaymentCreateInput } from './schemas';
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
    !hasPermission(context, 'finance.payment.view') &&
    !hasPermission(context, 'finance.dashboard.view')
  ) {
    throw financeError(403, 'forbidden', 'You cannot view payments');
  }
}

export async function registerPayment(context: AuthContext, input: PaymentCreateInput) {
  if (!hasPermission(context, 'finance.payment.create')) {
    throw financeError(403, 'forbidden', 'You cannot register payments');
  }
  await requireBranch(context, input.branchId);

  const existingPayment = await withSqliteRetry(() =>
    prisma.payment.findUnique({
      where: {
        organizationId_idempotencyKey: {
          organizationId: context.user.organizationId,
          idempotencyKey: input.idempotencyKey,
        },
      },
    }),
  );
  if (existingPayment) {
    return { payment: existingPayment, idempotent: true };
  }

  const [student, method, configuration, organization] = await Promise.all([
    assertStudentInBranch(prisma, {
      organizationId: context.user.organizationId,
      branchId: input.branchId,
      studentId: input.studentId,
    }),
    withSqliteRetry(() =>
      prisma.paymentMethod.findFirst({
        where: {
          id: input.paymentMethodId,
          organizationId: context.user.organizationId,
          isActive: true,
        },
      }),
    ),
    ensureFinanceConfiguration(context, input.branchId),
    getOrganization(prisma, context.user.organizationId),
  ]);
  if (!student) throw financeError(404, 'student_not_found', 'Student was not found');
  if (!method) throw financeError(404, 'payment_method_not_found', 'Payment method was not found');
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

  const allocationIds = input.allocations.map((allocation) => allocation.invoiceId);
  if (new Set(allocationIds).size !== allocationIds.length) {
    throw financeError(400, 'duplicate_allocation', 'An invoice can only be allocated once');
  }
  const allocatedMinor = input.allocations.reduce(
    (sum, allocation) => sum + allocation.amountMinor,
    0,
  );
  if (allocatedMinor > input.amountMinor) {
    throw financeError(400, 'allocation_exceeds_payment', 'Allocations exceed the payment amount');
  }
  const unallocatedMinor = input.amountMinor - allocatedMinor;
  if (unallocatedMinor > 0 && !configuration.allowAdvancePayments) {
    throw financeError(
      400,
      'advance_not_allowed',
      'Unallocated advance payments are disabled for this branch',
    );
  }

  const invoices = await withSqliteRetry(() =>
    prisma.invoice.findMany({
      where: {
        organizationId: context.user.organizationId,
        id: { in: allocationIds },
        branchId: input.branchId,
        studentId: input.studentId,
      },
    }),
  );
  const invoiceMap = new Map(invoices.map((invoice) => [invoice.id, invoice]));
  for (const allocation of input.allocations) {
    const invoice = invoiceMap.get(allocation.invoiceId);
    if (!invoice) throw financeError(404, 'invoice_not_found', 'Invoice was not found');
    if (invoice.currencyCode !== input.currencyCode) {
      throw financeError(
        400,
        'currency_mismatch',
        'Payment allocations must use the invoice currency',
      );
    }
    if (!['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'].includes(invoice.status)) {
      throw financeError(409, 'invoice_not_payable', 'The invoice is not payable');
    }
    if (allocation.amountMinor > invoice.balanceMinor) {
      throw financeError(
        400,
        'allocation_exceeds_balance',
        'Allocation exceeds the invoice balance',
      );
    }
  }

  if (input.cashierSessionId) {
    const cashierSessionId = input.cashierSessionId;
    const session = await withSqliteRetry(() =>
      prisma.cashierSession.findFirst({
        where: {
          id: cashierSessionId,
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          currencyCode: input.currencyCode,
          status: 'OPEN',
          cashierId: context.user.id,
        },
      }),
    );
    if (!session) {
      throw financeError(
        409,
        'cashier_session_invalid',
        'The cashier session is not open for this user',
      );
    }
  }

  try {
    return await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const snapshot = await createExchangeRateSnapshot(tx, {
          context,
          branchId: input.branchId,
          currencyCode: input.currencyCode,
          effectiveDate: input.paymentDate,
        });
        const baseAmountMinor = convertToBaseMinor({
          amountMinor: input.amountMinor,
          rate: snapshot.rate,
          transactionPrecision: currencyMeta.precision,
          basePrecision: baseMeta.precision,
          roundingMode: organization.roundingMode as FinanceRoundingMode,
        });
        const receiptNumber = await nextDocumentNumber(tx, {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          documentType: 'RECEIPT',
          prefix: configuration.receiptPrefix,
          padding: configuration.documentPadding,
        });
        const payment = await tx.payment.create({
          data: {
            organizationId: context.user.organizationId,
            branchId: input.branchId,
            studentId: input.studentId,
            receiptNumber,
            paymentDate: input.paymentDate,
            paymentMethodId: input.paymentMethodId,
            currencyCode: input.currencyCode,
            exchangeRateSnapshotId: snapshot.id,
            exchangeRate: snapshot.rate,
            baseCurrencyCode: organization.baseCurrencyCode,
            amountMinor: input.amountMinor,
            baseAmountMinor,
            unallocatedMinor,
            reference: input.reference ?? null,
            cashierId: context.user.id,
            cashierSessionId: input.cashierSessionId ?? null,
            notes: input.notes ?? null,
            status: 'CONFIRMED',
            idempotencyKey: input.idempotencyKey,
          },
        });
        for (const allocation of input.allocations) {
          const invoice = invoiceMap.get(allocation.invoiceId);
          if (!invoice) continue;
          const allocationBase = convertToBaseMinor({
            amountMinor: allocation.amountMinor,
            rate: snapshot.rate,
            transactionPrecision: currencyMeta.precision,
            basePrecision: baseMeta.precision,
            roundingMode: organization.roundingMode as FinanceRoundingMode,
          });
          await tx.paymentAllocation.create({
            data: {
              organizationId: context.user.organizationId,
              paymentId: payment.id,
              invoiceId: allocation.invoiceId,
              amountMinor: allocation.amountMinor,
              baseAmountMinor: allocationBase,
            },
          });
          await recalculateInvoice(tx, allocation.invoiceId);
          await recordFinanceEvent(tx, {
            organizationId: context.user.organizationId,
            branchId: input.branchId,
            entityType: 'Invoice',
            entityId: allocation.invoiceId,
            action: SECURITY_AUDIT_ACTIONS.financePaymentAllocated,
            actorId: context.user.id,
          });
        }
        await recordFinanceEvent(tx, {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          entityType: 'Payment',
          entityId: payment.id,
          action: SECURITY_AUDIT_ACTIONS.financePaymentRegistered,
          toStatus: payment.status,
          actorId: context.user.id,
        });
        await notifyStudentWorkflow(tx, {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          studentId: input.studentId,
          category: 'FINANCE',
          priority: 'NORMAL',
          titleEn: 'Payment receipt recorded',
          titleAr: 'تم تسجيل إيصال دفع',
          bodyEn: `Payment receipt ${receiptNumber} was recorded.`,
          bodyAr: `تم تسجيل إيصال الدفع ${receiptNumber}.`,
          entityType: 'Payment',
          entityId: payment.id,
          actionUrl: '/portal/finance',
          dedupeKeyPrefix: `finance-payment:${payment.id}`,
        });
        return { payment, idempotent: false };
      }),
    );
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002') {
      const duplicate = await withSqliteRetry(() =>
        prisma.payment.findUnique({
          where: {
            organizationId_idempotencyKey: {
              organizationId: context.user.organizationId,
              idempotencyKey: input.idempotencyKey,
            },
          },
        }),
      );
      if (duplicate) return { payment: duplicate, idempotent: true };
    }
    throw error;
  }
}

export async function reversePayment(context: AuthContext, paymentId: string, reason: string) {
  if (!hasPermission(context, 'finance.payment.reverse')) {
    throw financeError(403, 'forbidden', 'You cannot reverse payments');
  }
  const branchIds = await accessibleBranchIds(context);
  const payment = await withSqliteRetry(() =>
    prisma.payment.findFirst({
      where: {
        id: paymentId,
        organizationId: context.user.organizationId,
        branchId: { in: branchIds },
      },
      include: { refunds: true },
    }),
  );
  if (!payment) throw financeError(404, 'payment_not_found', 'Payment was not found');
  if (payment.status === 'REVERSED') {
    throw financeError(409, 'already_reversed', 'The payment is already reversed');
  }
  if (payment.refunds.some((refund) => refund.status === 'EXECUTED')) {
    throw financeError(
      409,
      'refund_executed',
      'A payment with an executed refund cannot be reversed',
    );
  }
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      await tx.paymentReversal.create({
        data: {
          organizationId: context.user.organizationId,
          paymentId: payment.id,
          reason,
          requestedBy: context.user.id,
          approvedBy: context.user.id,
        },
      });
      const updated = await tx.payment.update({
        where: { id: payment.id },
        data: { status: 'REVERSED', reversedAt: new Date() },
      });
      const allocations = await tx.paymentAllocation.findMany({
        where: { paymentId: payment.id },
      });
      for (const allocation of allocations) {
        await recalculateInvoice(tx, allocation.invoiceId);
      }
      await recordFinanceEvent(tx, {
        organizationId: context.user.organizationId,
        branchId: payment.branchId,
        entityType: 'Payment',
        entityId: payment.id,
        action: SECURITY_AUDIT_ACTIONS.financePaymentReversed,
        fromStatus: payment.status,
        toStatus: 'REVERSED',
        reason,
        actorId: context.user.id,
      });
      return updated;
    }),
  );
}

export async function listPayments(
  context: AuthContext,
  filters: {
    branchId?: string;
    studentId?: string;
    status?: string;
    methodId?: string;
    from?: string;
    to?: string;
    page?: number;
    pageSize?: number;
  } = {},
) {
  assertView(context);
  const branchIds = await accessibleBranchIds(context);
  const page = filters.page ?? 1;
  const pageSize = filters.pageSize ?? 25;
  const where: Prisma.PaymentWhereInput = {
    organizationId: context.user.organizationId,
    branchId: { in: filters.branchId ? [filters.branchId] : branchIds },
    ...(filters.studentId ? { studentId: filters.studentId } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.methodId ? { paymentMethodId: filters.methodId } : {}),
    ...(filters.from || filters.to
      ? {
          paymentDate: {
            ...(filters.from ? { gte: new Date(filters.from) } : {}),
            ...(filters.to ? { lte: new Date(filters.to) } : {}),
          },
        }
      : {}),
  };
  const [items, total] = await Promise.all([
    withSqliteRetry(() =>
      prisma.payment.findMany({
        where,
        include: {
          student: { include: { personProfile: true } },
          branch: true,
          paymentMethod: true,
          allocations: { include: { invoice: true } },
        },
        orderBy: { paymentDate: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ),
    withSqliteRetry(() => prisma.payment.count({ where })),
  ]);
  return {
    items: items.map((payment) => ({
      id: payment.id,
      receiptNumber: payment.receiptNumber,
      branchId: payment.branchId,
      branchNameEn: payment.branch.nameEn,
      branchNameAr: payment.branch.nameAr,
      studentId: payment.studentId,
      studentNameEn: payment.student.personProfile.nameEn,
      studentNameAr: payment.student.personProfile.nameAr,
      paymentDate: payment.paymentDate,
      methodNameEn: payment.paymentMethod.nameEn,
      methodNameAr: payment.paymentMethod.nameAr,
      currencyCode: payment.currencyCode,
      amountMinor: payment.amountMinor,
      unallocatedMinor: payment.unallocatedMinor,
      status: payment.status,
      allocationCount: payment.allocations.length,
    })),
    pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
  };
}

export async function getPayment(context: AuthContext, paymentId: string) {
  assertView(context);
  const branchIds = await accessibleBranchIds(context);
  const payment = await withSqliteRetry(() =>
    prisma.payment.findFirst({
      where: {
        id: paymentId,
        organizationId: context.user.organizationId,
        branchId: { in: branchIds },
      },
      include: {
        student: { include: { personProfile: true } },
        branch: true,
        paymentMethod: true,
        allocations: { include: { invoice: true } },
        reversal: true,
        refunds: true,
      },
    }),
  );
  if (!payment) throw financeError(404, 'payment_not_found', 'Payment was not found');
  return payment;
}
