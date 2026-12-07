import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import { SECURITY_AUDIT_ACTIONS } from '../security/constants';
import type { AuthContext } from '../security/session';
import type { ReportQueryInput } from './schemas';
import { buildStudentAccount } from './accounts';
import { financeError, pageParams, requireBranch } from './shared';
import { recordFinanceEvent } from './shared';

function assertView(context: AuthContext): void {
  if (
    !hasPermission(context, 'finance.report.view') &&
    !hasPermission(context, 'finance.dashboard.view')
  ) {
    throw financeError(403, 'forbidden', 'You cannot view finance reports');
  }
}

function dateFilter(from?: Date, to?: Date) {
  return {
    ...(from ? { gte: from } : {}),
    ...(to ? { lte: to } : {}),
  };
}

function groupSum<T>(
  rows: T[],
  key: (row: T) => string,
  amount: (row: T) => number,
): Array<{ key: string; amountMinor: number; count: number }> {
  const map = new Map<string, { amountMinor: number; count: number }>();
  for (const row of rows) {
    const group = key(row);
    const current = map.get(group) ?? { amountMinor: 0, count: 0 };
    current.amountMinor += amount(row);
    current.count += 1;
    map.set(group, current);
  }
  return [...map.entries()]
    .map(([groupKey, value]) => ({ key: groupKey, ...value }))
    .sort((a, b) => b.amountMinor - a.amountMinor);
}

function paginate<T>(rows: T[], page?: number, pageSize?: number) {
  const params = pageParams(page, pageSize);
  return {
    rows: rows.slice(params.skip, params.skip + params.take),
    pagination: {
      page: params.page,
      pageSize: params.pageSize,
      total: rows.length,
      totalPages: Math.ceil(rows.length / params.pageSize),
    },
  };
}

export async function getFinanceReport(context: AuthContext, query: ReportQueryInput) {
  assertView(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  const branchIds = query.branchId
    ? [query.branchId]
    : context.allBranches
      ? (
          await withSqliteRetry(() =>
            prisma.branch.findMany({
              where: { organizationId: context.user.organizationId, isActive: true },
              select: { id: true },
            }),
          )
        ).map((branch) => branch.id)
      : [...context.branchIds];
  const baseWhere = {
    organizationId: context.user.organizationId,
    branchId: { in: branchIds },
  };

  if (query.type === 'STUDENT_STATEMENT') {
    if (!query.studentId) throw financeError(400, 'student_required', 'A student is required');
    const account = await buildStudentAccount(context, query.studentId, {
      branchId: query.branchId,
      academicYearId: query.academicYearId,
      invoiceStatus: query.status,
    });
    return { type: query.type, account, pagination: null };
  }

  if (query.type === 'OUTSTANDING_FEES' || query.type === 'OVERDUE_INVOICES') {
    const now = new Date();
    const invoices = await withSqliteRetry(() =>
      prisma.invoice.findMany({
        where: {
          ...baseWhere,
          ...(query.academicYearId ? { academicYearId: query.academicYearId } : {}),
          status: { in: ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'] },
          balanceMinor: { gt: 0 },
          ...(query.type === 'OVERDUE_INVOICES' ? { dueDate: { lt: now } } : {}),
          ...(query.from || query.to ? { dueDate: dateFilter(query.from, query.to) } : {}),
        },
        include: {
          student: { include: { personProfile: true } },
          branch: true,
          academicYear: true,
        },
        orderBy: { dueDate: 'asc' },
      }),
    );
    const rows = invoices.map((invoice) => ({
      id: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      branchNameEn: invoice.branch.nameEn,
      branchNameAr: invoice.branch.nameAr,
      studentNameEn: invoice.student.personProfile.nameEn,
      studentNameAr: invoice.student.personProfile.nameAr,
      academicYearName: invoice.academicYear.name,
      dueDate: invoice.dueDate,
      currencyCode: invoice.currencyCode,
      totalMinor: invoice.totalMinor,
      paidMinor: invoice.paidMinor,
      balanceMinor: invoice.balanceMinor,
      status: invoice.status,
    }));
    return {
      type: query.type,
      summary: {
        outstandingMinor: rows.reduce((sum, row) => sum + row.balanceMinor, 0),
        invoiceCount: rows.length,
      },
      ...paginate(rows, query.page, query.pageSize),
    };
  }

  if (
    query.type === 'DAILY_COLLECTION' ||
    query.type === 'MONTHLY_COLLECTION' ||
    query.type === 'COLLECTION_BY_BRANCH' ||
    query.type === 'PAYMENTS_BY_METHOD'
  ) {
    const payments = await withSqliteRetry(() =>
      prisma.payment.findMany({
        where: {
          ...baseWhere,
          status: 'CONFIRMED',
          paymentDate: dateFilter(query.from, query.to),
          ...(query.paymentMethodId ? { paymentMethodId: query.paymentMethodId } : {}),
        },
        include: { branch: true, paymentMethod: true },
        orderBy: { paymentDate: 'asc' },
      }),
    );
    const keyFor = (payment: (typeof payments)[number]) => {
      if (query.type === 'DAILY_COLLECTION') {
        return `${payment.currencyCode}:${payment.paymentDate.toISOString().slice(0, 10)}`;
      }
      if (query.type === 'MONTHLY_COLLECTION') {
        return `${payment.currencyCode}:${payment.paymentDate.toISOString().slice(0, 7)}`;
      }
      if (query.type === 'COLLECTION_BY_BRANCH') {
        return `${payment.currencyCode}:${payment.branchId}:${payment.branch.nameEn}`;
      }
      return `${payment.currencyCode}:${payment.paymentMethodId}:${payment.paymentMethod.nameEn}`;
    };
    const groups = groupSum(payments, keyFor, (payment) => payment.amountMinor);
    const rows = groups.map((group) => {
      const [currencyCode, ...parts] = group.key.split(':');
      return {
        group: parts.join(' · '),
        currencyCode,
        amountMinor: group.amountMinor,
        count: group.count,
      };
    });
    return {
      type: query.type,
      summary: {
        collectedMinorByCurrency: Object.fromEntries(
          [...new Set(rows.map((row) => row.currencyCode))].map((currency) => [
            currency,
            rows
              .filter((row) => row.currencyCode === currency)
              .reduce((sum, row) => sum + row.amountMinor, 0),
          ]),
        ),
        paymentCount: payments.length,
      },
      ...paginate(rows, query.page, query.pageSize),
    };
  }

  if (query.type === 'COLLECTION_BY_CATEGORY') {
    const allocations = await withSqliteRetry(() =>
      prisma.paymentAllocation.findMany({
        where: {
          organizationId: context.user.organizationId,
          payment: {
            branchId: { in: branchIds },
            status: 'CONFIRMED',
            paymentDate: dateFilter(query.from, query.to),
          },
          invoice: query.feeCategoryId
            ? { lines: { some: { feeItem: { categoryId: query.feeCategoryId } } } }
            : undefined,
        },
        include: {
          payment: true,
          invoice: {
            include: { lines: { include: { feeItem: { include: { category: true } } } } },
          },
        },
      }),
    );
    const categoryTotals = new Map<string, { amountMinor: number; count: number }>();
    for (const allocation of allocations) {
      const lines = allocation.invoice.lines.filter(
        (line) => !query.feeCategoryId || line.feeItem.categoryId === query.feeCategoryId,
      );
      const totalWeight = lines.reduce((sum, line) => sum + line.netAmountMinor, 0);
      if (totalWeight <= 0) continue;
      let remaining = allocation.amountMinor;
      lines.forEach((line, index) => {
        const share =
          index === lines.length - 1
            ? remaining
            : Math.floor((allocation.amountMinor * line.netAmountMinor) / totalWeight);
        remaining -= share;
        const key = `${allocation.payment.currencyCode}:${line.feeItem.categoryId}:${line.feeItem.category.nameEn}`;
        const current = categoryTotals.get(key) ?? { amountMinor: 0, count: 0 };
        current.amountMinor += share;
        current.count += 1;
        categoryTotals.set(key, current);
      });
    }
    const rows = [...categoryTotals.entries()].map(([key, value]) => {
      const [currencyCode, categoryId, categoryName] = key.split(':');
      return {
        currencyCode,
        categoryId,
        categoryName,
        amountMinor: value.amountMinor,
        count: value.count,
      };
    });
    return {
      type: query.type,
      summary: { categoryCount: rows.length },
      ...paginate(rows, query.page, query.pageSize),
    };
  }

  if (query.type === 'DISCOUNTS') {
    const discounts = await withSqliteRetry(() =>
      prisma.studentDiscount.findMany({
        where: {
          ...baseWhere,
          ...(query.status ? { status: query.status } : {}),
          createdAt: dateFilter(query.from, query.to),
        },
        include: { student: { include: { personProfile: true } }, feeItem: true, branch: true },
        orderBy: { createdAt: 'desc' },
      }),
    );
    const rows = discounts.map((discount) => ({
      id: discount.id,
      branchNameEn: discount.branch.nameEn,
      branchNameAr: discount.branch.nameAr,
      studentNameEn: discount.student.personProfile.nameEn,
      studentNameAr: discount.student.personProfile.nameAr,
      feeItemNameEn: discount.feeItem?.nameEn ?? null,
      feeItemNameAr: discount.feeItem?.nameAr ?? null,
      type: discount.type,
      amountMinor: discount.amountMinor,
      basisPoints: discount.basisPoints,
      reason: discount.reason,
      status: discount.status,
      createdAt: discount.createdAt,
    }));
    return {
      type: query.type,
      summary: { count: rows.length },
      ...paginate(rows, query.page, query.pageSize),
    };
  }

  if (query.type === 'REFUNDS') {
    const refunds = await withSqliteRetry(() =>
      prisma.refund.findMany({
        where: {
          ...baseWhere,
          ...(query.status ? { status: query.status } : {}),
          createdAt: dateFilter(query.from, query.to),
        },
        include: { student: { include: { personProfile: true } }, branch: true, payment: true },
        orderBy: { createdAt: 'desc' },
      }),
    );
    const rows = refunds.map((refund) => ({
      id: refund.id,
      refundNumber: refund.refundNumber,
      branchNameEn: refund.branch.nameEn,
      branchNameAr: refund.branch.nameAr,
      studentNameEn: refund.student.personProfile.nameEn,
      studentNameAr: refund.student.personProfile.nameAr,
      paymentReceiptNumber: refund.payment?.receiptNumber ?? null,
      amountMinor: refund.amountMinor,
      currencyCode: refund.currencyCode,
      status: refund.status,
      reason: refund.reason,
      executedAt: refund.executedAt,
    }));
    return {
      type: query.type,
      summary: {
        requestedMinor: rows
          .filter((row) => row.status === 'REQUESTED')
          .reduce((sum, row) => sum + row.amountMinor, 0),
        executedMinor: rows
          .filter((row) => row.status === 'EXECUTED')
          .reduce((sum, row) => sum + row.amountMinor, 0),
      },
      ...paginate(rows, query.page, query.pageSize),
    };
  }

  if (query.type === 'ADVANCES') {
    const payments = await withSqliteRetry(() =>
      prisma.payment.findMany({
        where: {
          ...baseWhere,
          status: 'CONFIRMED',
          unallocatedMinor: { gt: 0 },
          paymentDate: dateFilter(query.from, query.to),
        },
        include: { student: { include: { personProfile: true } }, branch: true },
        orderBy: { paymentDate: 'desc' },
      }),
    );
    const rows = payments.map((payment) => ({
      id: payment.id,
      receiptNumber: payment.receiptNumber,
      branchNameEn: payment.branch.nameEn,
      branchNameAr: payment.branch.nameAr,
      studentNameEn: payment.student.personProfile.nameEn,
      studentNameAr: payment.student.personProfile.nameAr,
      currencyCode: payment.currencyCode,
      amountMinor: payment.amountMinor,
      unallocatedMinor: payment.unallocatedMinor,
      paymentDate: payment.paymentDate,
    }));
    return {
      type: query.type,
      summary: { advanceCount: rows.length },
      ...paginate(rows, query.page, query.pageSize),
    };
  }

  if (query.type === 'CASHIER_SUMMARY') {
    const sessions = await withSqliteRetry(() =>
      prisma.cashierSession.findMany({
        where: {
          ...baseWhere,
          openedAt: dateFilter(query.from, query.to),
          ...(query.status ? { status: query.status } : {}),
        },
        include: { branch: true, payments: true },
        orderBy: { openedAt: 'desc' },
      }),
    );
    const rows = sessions.map((session) => ({
      id: session.id,
      branchNameEn: session.branch.nameEn,
      branchNameAr: session.branch.nameAr,
      cashierId: session.cashierId,
      currencyCode: session.currencyCode,
      status: session.status,
      openingBalanceMinor: session.openingBalanceMinor,
      expectedCashMinor: session.expectedCashMinor,
      countedCashMinor: session.countedCashMinor,
      differenceMinor: session.differenceMinor,
      paymentCount: session.payments.length,
      openedAt: session.openedAt,
      closedAt: session.closedAt,
    }));
    return {
      type: query.type,
      summary: { sessionCount: rows.length },
      ...paginate(rows, query.page, query.pageSize),
    };
  }

  const invoices = await withSqliteRetry(() =>
    prisma.invoice.findMany({
      where: {
        ...baseWhere,
        ...(query.academicYearId ? { academicYearId: query.academicYearId } : {}),
        status: { not: 'CANCELLED' },
      },
      include: { academicYear: true },
    }),
  );
  const refunds = await withSqliteRetry(() =>
    prisma.refund.findMany({
      where: { ...baseWhere, status: 'EXECUTED' },
      include: { invoice: true },
    }),
  );
  const byYear = new Map<
    string,
    {
      academicYearName: string;
      chargesMinor: number;
      paidMinor: number;
      outstandingMinor: number;
      collectedMinor: number;
      refundedMinor: number;
    }
  >();
  for (const invoice of invoices) {
    const current = byYear.get(invoice.academicYearId) ?? {
      academicYearName: invoice.academicYear.name,
      chargesMinor: 0,
      paidMinor: 0,
      outstandingMinor: 0,
      collectedMinor: 0,
      refundedMinor: 0,
    };
    current.chargesMinor += invoice.totalMinor;
    current.paidMinor += invoice.paidMinor;
    current.collectedMinor += invoice.paidMinor;
    current.outstandingMinor += invoice.balanceMinor;
    byYear.set(invoice.academicYearId, current);
  }
  for (const refund of refunds) {
    if (!refund.invoice) continue;
    const current = byYear.get(refund.invoice.academicYearId);
    if (current) current.refundedMinor += refund.amountMinor;
  }
  const rows = [...byYear.entries()].map(([academicYearId, value]) => ({
    academicYearId,
    ...value,
  }));
  return {
    type: query.type,
    summary: {
      chargeTotalMinor: rows.reduce((sum, row) => sum + row.chargesMinor, 0),
      outstandingTotalMinor: rows.reduce((sum, row) => sum + row.outstandingMinor, 0),
    },
    ...paginate(rows, query.page, query.pageSize),
  };
}

export async function recordReportExport(context: AuthContext, reportType: string) {
  if (!hasPermission(context, 'finance.report.export')) {
    throw financeError(403, 'forbidden', 'You cannot export finance reports');
  }
  await recordFinanceEvent(prisma, {
    organizationId: context.user.organizationId,
    entityType: 'FinanceReport',
    entityId: reportType,
    action: SECURITY_AUDIT_ACTIONS.financeReportExported,
    actorId: context.user.id,
  });
}
