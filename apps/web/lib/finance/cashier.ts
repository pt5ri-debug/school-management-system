import 'server-only';
import type { Prisma } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import { SECURITY_AUDIT_ACTIONS } from '../security/constants';
import type { AuthContext } from '../security/session';
import {
  accessibleBranchIds,
  financeError,
  getCurrencyMetadata,
  recordFinanceEvent,
  requireBranch,
} from './shared';

function assertView(context: AuthContext): void {
  if (
    !hasPermission(context, 'finance.cashier.manage') &&
    !hasPermission(context, 'finance.dashboard.view')
  ) {
    throw financeError(403, 'forbidden', 'You cannot view cashier sessions');
  }
}

export async function listCashierSessions(
  context: AuthContext,
  filters: { branchId?: string; status?: string; page?: number; pageSize?: number } = {},
) {
  assertView(context);
  const branchIds = await accessibleBranchIds(context);
  const page = filters.page ?? 1;
  const pageSize = filters.pageSize ?? 25;
  const where: Prisma.CashierSessionWhereInput = {
    organizationId: context.user.organizationId,
    branchId: { in: filters.branchId ? [filters.branchId] : branchIds },
    ...(filters.status ? { status: filters.status } : {}),
  };
  const [items, total] = await Promise.all([
    withSqliteRetry(() =>
      prisma.cashierSession.findMany({
        where,
        include: { branch: true, currency: true, payments: true },
        orderBy: { openedAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ),
    withSqliteRetry(() => prisma.cashierSession.count({ where })),
  ]);
  return {
    items: items.map((session) => ({
      id: session.id,
      branchNameEn: session.branch.nameEn,
      branchNameAr: session.branch.nameAr,
      cashierId: session.cashierId,
      currencyCode: session.currencyCode,
      openingBalanceMinor: session.openingBalanceMinor,
      status: session.status,
      openedAt: session.openedAt,
      closedAt: session.closedAt,
      expectedCashMinor: session.expectedCashMinor,
      countedCashMinor: session.countedCashMinor,
      differenceMinor: session.differenceMinor,
      paymentCount: session.payments.length,
    })),
    pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
  };
}

export async function openCashierSession(
  context: AuthContext,
  input: { branchId: string; currencyCode: string; openingBalanceMinor: number },
) {
  if (!hasPermission(context, 'finance.cashier.manage')) {
    throw financeError(403, 'forbidden', 'You cannot open cashier sessions');
  }
  await requireBranch(context, input.branchId);
  await getCurrencyMetadata(prisma, context.user.organizationId, input.currencyCode);
  const existing = await withSqliteRetry(() =>
    prisma.cashierSession.findFirst({
      where: {
        organizationId: context.user.organizationId,
        branchId: input.branchId,
        cashierId: context.user.id,
        status: 'OPEN',
      },
    }),
  );
  if (existing) {
    throw financeError(409, 'cashier_session_open', 'A cashier session is already open');
  }
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const session = await tx.cashierSession.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          cashierId: context.user.id,
          currencyCode: input.currencyCode,
          openingBalanceMinor: input.openingBalanceMinor,
        },
      });
      await recordFinanceEvent(tx, {
        organizationId: context.user.organizationId,
        branchId: input.branchId,
        entityType: 'CashierSession',
        entityId: session.id,
        action: SECURITY_AUDIT_ACTIONS.financeCashierOpened,
        toStatus: 'OPEN',
        actorId: context.user.id,
      });
      return session;
    }),
  );
}

export async function closeCashierSession(
  context: AuthContext,
  sessionId: string,
  input: { countedCashMinor: number; notes?: string },
) {
  if (!hasPermission(context, 'finance.cashier.manage')) {
    throw financeError(403, 'forbidden', 'You cannot close cashier sessions');
  }
  const branchIds = await accessibleBranchIds(context);
  const session = await withSqliteRetry(() =>
    prisma.cashierSession.findFirst({
      where: {
        id: sessionId,
        organizationId: context.user.organizationId,
        branchId: { in: branchIds },
      },
    }),
  );
  if (!session)
    throw financeError(404, 'cashier_session_not_found', 'Cashier session was not found');
  if (session.status !== 'OPEN')
    throw financeError(409, 'invalid_state', 'Cashier session is not open');
  if (session.cashierId !== context.user.id && !context.allBranches) {
    throw financeError(
      403,
      'forbidden',
      'Only the cashier or an all-branch manager can close this session',
    );
  }

  const [cashPayments, cashRefunds] = await Promise.all([
    withSqliteRetry(() =>
      prisma.payment.aggregate({
        where: {
          organizationId: context.user.organizationId,
          cashierSessionId: session.id,
          status: 'CONFIRMED',
          paymentMethod: { isCash: true },
        },
        _sum: { amountMinor: true },
      }),
    ),
    withSqliteRetry(() =>
      prisma.refund.aggregate({
        where: {
          organizationId: context.user.organizationId,
          branchId: session.branchId,
          status: 'EXECUTED',
          executedAt: { gte: session.openedAt },
          paymentMethod: { isCash: true },
        },
        _sum: { amountMinor: true },
      }),
    ),
  ]);
  const expectedCashMinor =
    session.openingBalanceMinor +
    (cashPayments._sum.amountMinor ?? 0) -
    (cashRefunds._sum.amountMinor ?? 0);
  const differenceMinor = input.countedCashMinor - expectedCashMinor;

  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const updated = await tx.cashierSession.update({
        where: { id: session.id },
        data: {
          status: 'CLOSED',
          closedAt: new Date(),
          expectedCashMinor,
          countedCashMinor: input.countedCashMinor,
          differenceMinor,
          notes: input.notes ?? session.notes,
        },
      });
      await recordFinanceEvent(tx, {
        organizationId: context.user.organizationId,
        branchId: session.branchId,
        entityType: 'CashierSession',
        entityId: session.id,
        action: SECURITY_AUDIT_ACTIONS.financeCashierClosed,
        fromStatus: session.status,
        toStatus: 'CLOSED',
        actorId: context.user.id,
      });
      return updated;
    }),
  );
}

export async function reviewCashierSession(
  context: AuthContext,
  sessionId: string,
  notes?: string,
) {
  if (!hasPermission(context, 'finance.cashier.manage')) {
    throw financeError(403, 'forbidden', 'You cannot review cashier sessions');
  }
  const branchIds = await accessibleBranchIds(context);
  const session = await withSqliteRetry(() =>
    prisma.cashierSession.findFirst({
      where: {
        id: sessionId,
        organizationId: context.user.organizationId,
        branchId: { in: branchIds },
      },
    }),
  );
  if (!session)
    throw financeError(404, 'cashier_session_not_found', 'Cashier session was not found');
  if (session.status !== 'CLOSED') {
    throw financeError(409, 'invalid_state', 'Only closed sessions can be reviewed');
  }
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const updated = await tx.cashierSession.update({
        where: { id: session.id },
        data: {
          status: 'REVIEWED',
          reviewedBy: context.user.id,
          reviewedAt: new Date(),
          notes: notes ?? session.notes,
        },
      });
      await recordFinanceEvent(tx, {
        organizationId: context.user.organizationId,
        branchId: session.branchId,
        entityType: 'CashierSession',
        entityId: session.id,
        action: SECURITY_AUDIT_ACTIONS.financeCashierReviewed,
        fromStatus: session.status,
        toStatus: 'REVIEWED',
        actorId: context.user.id,
      });
      return updated;
    }),
  );
}
