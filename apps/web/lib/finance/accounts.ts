import 'server-only';
import type { Prisma } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import type { AuthContext } from '../security/session';
import { assertLinkedStudentAccess } from '../attendance/visibility';
import { financeError, requireBranch } from './shared';

export interface AccountFilters {
  academicYearId?: string;
  branchId?: string;
  invoiceStatus?: string;
  transactionType?: string;
}

export async function buildStudentAccount(
  context: AuthContext,
  studentId: string,
  filters: AccountFilters,
) {
  const student = await withSqliteRetry(() =>
    prisma.student.findFirst({
      where: { id: studentId, organizationId: context.user.organizationId },
      include: {
        personProfile: true,
        branch: true,
        enrollments: {
          where: { status: 'ACTIVE' },
          include: { academicYear: true, grade: true, section: true },
          orderBy: { enrollmentDate: 'desc' },
          take: 1,
        },
      },
    }),
  );
  if (!student) throw financeError(404, 'student_not_found', 'Student was not found');
  if (filters.branchId && filters.branchId !== student.branchId) {
    throw financeError(404, 'student_not_found', 'Student was not found');
  }

  const invoiceWhere: Prisma.InvoiceWhereInput = {
    organizationId: context.user.organizationId,
    studentId,
    ...(filters.branchId ? { branchId: filters.branchId } : {}),
    ...(filters.academicYearId ? { academicYearId: filters.academicYearId } : {}),
    ...(filters.invoiceStatus ? { status: filters.invoiceStatus } : {}),
  };
  const paymentWhere: Prisma.PaymentWhereInput = {
    organizationId: context.user.organizationId,
    studentId,
    ...(filters.branchId ? { branchId: filters.branchId } : {}),
  };
  const [invoices, payments, discounts, refunds, adjustments] = await Promise.all([
    withSqliteRetry(() =>
      prisma.invoice.findMany({
        where: invoiceWhere,
        include: {
          lines: { include: { feeItem: { include: { category: true } } } },
          installments: { orderBy: { sequence: 'asc' } },
          allocations: { include: { payment: true } },
        },
        orderBy: { issueDate: 'desc' },
      }),
    ),
    withSqliteRetry(() =>
      prisma.payment.findMany({
        where: paymentWhere,
        include: {
          paymentMethod: true,
          allocations: { include: { invoice: true } },
          reversal: true,
          refunds: true,
        },
        orderBy: { paymentDate: 'desc' },
      }),
    ),
    withSqliteRetry(() =>
      prisma.studentDiscount.findMany({
        where: {
          organizationId: context.user.organizationId,
          studentId,
          ...(filters.branchId ? { branchId: filters.branchId } : {}),
        },
        include: { feeItem: true, invoice: true },
        orderBy: { createdAt: 'desc' },
      }),
    ),
    withSqliteRetry(() =>
      prisma.refund.findMany({
        where: {
          organizationId: context.user.organizationId,
          studentId,
          ...(filters.branchId ? { branchId: filters.branchId } : {}),
        },
        include: { payment: true, invoice: true, paymentMethod: true },
        orderBy: { createdAt: 'desc' },
      }),
    ),
    withSqliteRetry(() =>
      prisma.invoiceAdjustment.findMany({
        where: {
          organizationId: context.user.organizationId,
          studentId,
          ...(filters.branchId ? { branchId: filters.branchId } : {}),
          ...(filters.academicYearId
            ? { invoice: { academicYearId: filters.academicYearId } }
            : {}),
        },
        include: { invoice: true },
        orderBy: { createdAt: 'desc' },
      }),
    ),
  ]);

  const activeInvoices = invoices.filter((invoice) => invoice.status !== 'CANCELLED');
  const confirmedPayments = payments.filter((payment) => payment.status === 'CONFIRMED');
  const totalChargesMinor = activeInvoices.reduce((sum, invoice) => sum + invoice.totalMinor, 0);
  const invoiceDiscountMinor = activeInvoices.reduce(
    (sum, invoice) => sum + invoice.discountMinor,
    0,
  );
  const appliedAdjustments = adjustments.filter((adjustment) => adjustment.status === 'APPLIED');
  const creditAdjustmentMinor = appliedAdjustments
    .filter((adjustment) => adjustment.type !== 'DEBIT_NOTE' && adjustment.type !== 'REFUND')
    .reduce((sum, adjustment) => sum + adjustment.amountMinor, 0);
  const debitAdjustmentMinor = appliedAdjustments
    .filter((adjustment) => adjustment.type === 'DEBIT_NOTE' || adjustment.type === 'REFUND')
    .reduce((sum, adjustment) => sum + adjustment.amountMinor, 0);
  const collectedMinor = confirmedPayments.reduce((sum, payment) => sum + payment.amountMinor, 0);
  const allocatedMinor = confirmedPayments.reduce(
    (sum, payment) =>
      sum +
      payment.allocations.reduce((lineSum, allocation) => lineSum + allocation.amountMinor, 0),
    0,
  );
  const advanceMinor = confirmedPayments.reduce(
    (sum, payment) => sum + payment.unallocatedMinor,
    0,
  );
  const executedRefundMinor = refunds
    .filter((refund) => refund.status === 'EXECUTED')
    .reduce((sum, refund) => sum + refund.amountMinor, 0);
  const outstandingMinor = activeInvoices.reduce((sum, invoice) => sum + invoice.balanceMinor, 0);
  const now = new Date();
  const overdueMinor = activeInvoices
    .filter((invoice) => invoice.dueDate < now && invoice.balanceMinor > 0)
    .reduce((sum, invoice) => sum + invoice.balanceMinor, 0);

  const history = [
    ...invoices.map((invoice) => ({
      type: 'INVOICE' as const,
      id: invoice.id,
      date: invoice.issueDate ?? invoice.createdAt,
      reference: invoice.invoiceNumber,
      descriptionEn: `Invoice ${invoice.invoiceNumber}`,
      descriptionAr: `فاتورة ${invoice.invoiceNumber}`,
      amountMinor: invoice.totalMinor,
      currencyCode: invoice.currencyCode,
      status: invoice.status,
    })),
    ...payments.map((payment) => ({
      type: 'PAYMENT' as const,
      id: payment.id,
      date: payment.paymentDate,
      reference: payment.receiptNumber,
      descriptionEn: `Payment ${payment.receiptNumber}`,
      descriptionAr: `دفعة ${payment.receiptNumber}`,
      amountMinor: payment.amountMinor,
      currencyCode: payment.currencyCode,
      status: payment.status,
    })),
    ...refunds.map((refund) => ({
      type: 'REFUND' as const,
      id: refund.id,
      date: refund.executedAt ?? refund.createdAt,
      reference: refund.refundNumber,
      descriptionEn: `Refund ${refund.refundNumber}`,
      descriptionAr: `استرداد ${refund.refundNumber}`,
      amountMinor: refund.amountMinor,
      currencyCode: refund.currencyCode,
      status: refund.status,
    })),
    ...adjustments.map((adjustment) => ({
      type: 'ADJUSTMENT' as const,
      id: adjustment.id,
      date: adjustment.appliedAt ?? adjustment.createdAt,
      reference: adjustment.invoice.invoiceNumber,
      descriptionEn: `${adjustment.type} ${adjustment.reason}`,
      descriptionAr: `${adjustment.type} ${adjustment.reason}`,
      amountMinor: adjustment.amountMinor,
      currencyCode: adjustment.currencyCode,
      status: adjustment.status,
    })),
  ]
    .filter((entry) => !filters.transactionType || entry.type === filters.transactionType)
    .sort((a, b) => b.date.getTime() - a.date.getTime());

  return {
    student: {
      id: student.id,
      studentNumber: student.studentNumber,
      nameEn: student.personProfile.nameEn,
      nameAr: student.personProfile.nameAr,
      branchId: student.branchId,
      branchNameEn: student.branch.nameEn,
      branchNameAr: student.branch.nameAr,
      enrollment: student.enrollments[0]
        ? {
            academicYearName: student.enrollments[0].academicYear.name,
            gradeNameEn: student.enrollments[0].grade.nameEn,
            gradeNameAr: student.enrollments[0].grade.nameAr,
            sectionNameEn: student.enrollments[0].section.nameEn,
            sectionNameAr: student.enrollments[0].section.nameAr,
          }
        : null,
    },
    summary: {
      totalChargesMinor,
      invoiceDiscountMinor,
      creditAdjustmentMinor,
      debitAdjustmentMinor,
      collectedMinor,
      allocatedMinor,
      advanceMinor,
      executedRefundMinor,
      outstandingMinor,
      overdueMinor,
    },
    invoices: invoices.map((invoice) => ({
      id: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      billingPeriodKey: invoice.billingPeriodKey,
      issueDate: invoice.issueDate,
      dueDate: invoice.dueDate,
      currencyCode: invoice.currencyCode,
      subtotalMinor: invoice.subtotalMinor,
      discountMinor: invoice.discountMinor,
      totalMinor: invoice.totalMinor,
      paidMinor: invoice.paidMinor,
      adjustmentMinor: invoice.adjustmentMinor,
      balanceMinor: invoice.balanceMinor,
      status: invoice.status,
      lines: invoice.lines.map((line) => ({
        descriptionEn: line.descriptionEn,
        descriptionAr: line.descriptionAr,
        categoryNameEn: line.feeItem.category.nameEn,
        categoryNameAr: line.feeItem.category.nameAr,
        amountMinor: line.amountMinor,
        discountMinor: line.discountMinor,
        netAmountMinor: line.netAmountMinor,
      })),
      installments: invoice.installments.map((installment) => ({
        sequence: installment.sequence,
        dueDate: installment.dueDate,
        amountMinor: installment.amountMinor,
        paidMinor: installment.paidMinor,
      })),
    })),
    payments: payments.map((payment) => ({
      id: payment.id,
      receiptNumber: payment.receiptNumber,
      paymentDate: payment.paymentDate,
      methodNameEn: payment.paymentMethod.nameEn,
      methodNameAr: payment.paymentMethod.nameAr,
      currencyCode: payment.currencyCode,
      amountMinor: payment.amountMinor,
      unallocatedMinor: payment.unallocatedMinor,
      status: payment.status,
      allocations: payment.allocations.map((allocation) => ({
        invoiceId: allocation.invoiceId,
        invoiceNumber: allocation.invoice.invoiceNumber,
        amountMinor: allocation.amountMinor,
      })),
      reversalReason: payment.reversal?.reason ?? null,
    })),
    discounts: discounts.map((discount) => ({
      id: discount.id,
      type: discount.type,
      amountMinor: discount.amountMinor,
      basisPoints: discount.basisPoints,
      feeItemNameEn: discount.feeItem?.nameEn ?? null,
      feeItemNameAr: discount.feeItem?.nameAr ?? null,
      invoiceNumber: discount.invoice?.invoiceNumber ?? null,
      reason: discount.reason,
      status: discount.status,
      effectiveFrom: discount.effectiveFrom,
      effectiveTo: discount.effectiveTo,
    })),
    refunds: refunds.map((refund) => ({
      id: refund.id,
      refundNumber: refund.refundNumber,
      amountMinor: refund.amountMinor,
      currencyCode: refund.currencyCode,
      status: refund.status,
      reason: refund.reason,
      executedAt: refund.executedAt,
      paymentReceiptNumber: refund.payment?.receiptNumber ?? null,
      invoiceNumber: refund.invoice?.invoiceNumber ?? null,
    })),
    adjustments: adjustments.map((adjustment) => ({
      id: adjustment.id,
      invoiceNumber: adjustment.invoice.invoiceNumber,
      type: adjustment.type,
      amountMinor: adjustment.amountMinor,
      currencyCode: adjustment.currencyCode,
      reason: adjustment.reason,
      status: adjustment.status,
      appliedAt: adjustment.appliedAt,
    })),
    history,
  };
}

export async function getStudentFinancialAccount(
  context: AuthContext,
  studentId: string,
  filters: AccountFilters = {},
) {
  if (!hasPermission(context, 'finance.account.view')) {
    throw financeError(403, 'forbidden', 'You cannot view student financial accounts');
  }
  const student = await withSqliteRetry(() =>
    prisma.student.findFirst({
      where: { id: studentId, organizationId: context.user.organizationId },
      select: { branchId: true },
    }),
  );
  if (!student) throw financeError(404, 'student_not_found', 'Student was not found');
  await requireBranch(context, student.branchId);
  return buildStudentAccount(context, studentId, filters);
}

export async function getLinkedStudentFinancialAccount(
  context: AuthContext,
  studentId: string,
  filters: AccountFilters = {},
) {
  if (!hasPermission(context, 'finance.portal.view')) {
    throw financeError(403, 'forbidden', 'You cannot view linked student finance');
  }
  await assertLinkedStudentAccess(context, studentId);
  return buildStudentAccount(context, studentId, filters);
}
