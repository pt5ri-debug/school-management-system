import 'server-only';
import type { z } from 'zod';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import type { payrollPaymentBatchActionSchema, payrollPaymentBatchSchema } from './schemas';
import {
  accessibleBranchIds,
  assertPermission,
  createExchangeRateSnapshot,
  getCurrencyMetadata,
  getOrganization,
  getPayrollPeriod,
  nextPayrollNumber,
  pageParams,
  payrollError,
  recordPayrollAudit,
  requireBranch,
} from './shared';
import { PAYROLL_AUDIT_ACTIONS, PAYROLL_PERMISSIONS } from './constants';

type BatchCreateInput = z.infer<typeof payrollPaymentBatchSchema>;
type BatchActionInput = z.infer<typeof payrollPaymentBatchActionSchema>;

export const paymentBatchInclude = {
  period: true,
  branch: true,
  payments: {
    include: {
      entry: {
        include: {
          employee: { select: { id: true, employeeNumber: true, nameEn: true, nameAr: true } },
        },
      },
    },
  },
} as const;

export async function listPayrollPaymentBatches(
  context: AuthContext,
  query: { branchId?: string; periodId?: string; page?: number; pageSize?: number } = {},
) {
  assertPermission(context, PAYROLL_PERMISSIONS.paymentInitiate);
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  const { skip, take, page, pageSize } = pageParams(query.page, query.pageSize);
  const where = {
    organizationId: context.user.organizationId,
    branchId: { in: branchIds },
    ...(query.periodId ? { periodId: query.periodId } : {}),
  };
  const [batches, total] = await Promise.all([
    withSqliteRetry(() =>
      prisma.payrollPaymentBatch.findMany({
        where,
        include: paymentBatchInclude,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
    ),
    withSqliteRetry(() => prisma.payrollPaymentBatch.count({ where })),
  ]);
  return { batches, total, page, pageSize };
}

export async function initiatePayrollPaymentBatch(context: AuthContext, input: BatchCreateInput) {
  assertPermission(context, PAYROLL_PERMISSIONS.paymentInitiate);
  const period = await getPayrollPeriod(context, input.periodId);
  if (period.status !== 'FINALIZED') {
    throw payrollError(
      409,
      'period_not_finalized',
      'Payments can only be initiated for a finalized payroll period',
    );
  }
  const existing = await withSqliteRetry(() =>
    prisma.payrollPaymentBatch.findUnique({
      where: {
        organizationId_idempotencyKey: {
          organizationId: context.user.organizationId,
          idempotencyKey: input.idempotencyKey,
        },
      },
      include: paymentBatchInclude,
    }),
  );
  if (existing) return { batch: existing, idempotent: true };
  const active = await withSqliteRetry(() =>
    prisma.payrollPaymentBatch.findFirst({
      where: {
        organizationId: context.user.organizationId,
        periodId: period.id,
        status: 'INITIATED',
      },
    }),
  );
  if (active) {
    throw payrollError(409, 'payment_batch_active', 'A payment batch is already initiated');
  }
  const [method, currency, baseCurrency, organization] = await Promise.all([
    withSqliteRetry(() =>
      prisma.paymentMethod.findFirst({
        where: {
          id: input.paymentMethodId,
          organizationId: context.user.organizationId,
          isActive: true,
        },
      }),
    ),
    getCurrencyMetadata(prisma, context.user.organizationId, period.currencyCode),
    getOrganization(prisma, context.user.organizationId).then((org) =>
      getCurrencyMetadata(prisma, context.user.organizationId, org.baseCurrencyCode),
    ),
    getOrganization(prisma, context.user.organizationId),
  ]);
  if (!method) throw payrollError(404, 'payment_method_not_found', 'Payment method was not found');
  const entries = await withSqliteRetry(() =>
    prisma.payrollEntry.findMany({
      where: {
        organizationId: context.user.organizationId,
        periodId: period.id,
        calculationVersion: period.calculationVersion,
        status: 'FINALIZED',
      },
      orderBy: { employeeId: 'asc' },
    }),
  );
  if (entries.length === 0) {
    throw payrollError(409, 'no_finalized_entries', 'No finalized payroll entries were found');
  }
  const totalMinor = entries.reduce((sum, entry) => sum + entry.netMinor, 0);
  if (totalMinor <= 0) {
    throw payrollError(409, 'no_payable_amount', 'The payroll has no payable amount');
  }
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const current = await tx.payrollPeriod.findFirst({
        where: { id: period.id, organizationId: context.user.organizationId },
      });
      if (!current || current.status !== 'FINALIZED') {
        throw payrollError(409, 'period_not_finalized', 'Payroll period is no longer finalized');
      }
      const snapshot = await createExchangeRateSnapshot(tx, {
        context,
        branchId: period.branchId,
        currencyCode: period.currencyCode,
        effectiveDate: input.paymentDate,
      });
      const baseTotalMinor = entries.reduce(
        (sum, entry) =>
          sum +
          (entry.currencyCode === organization.baseCurrencyCode
            ? entry.netMinor
            : entry.baseNetMinor),
        0,
      );
      const batchNumber = await nextPayrollNumber(tx, {
        organizationId: context.user.organizationId,
        branchId: period.branchId,
        type: 'PAYMENT',
        prefix:
          (
            await tx.payrollSetting.findUnique({
              where: {
                organizationId_branchId: {
                  organizationId: context.user.organizationId,
                  branchId: period.branchId,
                },
              },
            })
          )?.paymentPrefix ?? 'PMT',
        padding: 5,
      });
      const batch = await tx.payrollPaymentBatch.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: period.branchId,
          periodId: period.id,
          batchNumber,
          paymentDate: input.paymentDate,
          paymentMethodId: input.paymentMethodId,
          currencyCode: period.currencyCode,
          exchangeRateSnapshotId: snapshot.id,
          exchangeRate: snapshot.rate,
          baseCurrencyCode: organization.baseCurrencyCode,
          totalMinor,
          baseTotalMinor,
          status: 'INITIATED',
          idempotencyKey: input.idempotencyKey,
          initiatedBy: context.user.id,
          notes: input.notes ?? null,
        },
      });
      for (const entry of entries) {
        const baseAmount =
          entry.currencyCode === organization.baseCurrencyCode
            ? entry.netMinor
            : entry.baseNetMinor;
        await tx.payrollPayment.create({
          data: {
            organizationId: context.user.organizationId,
            batchId: batch.id,
            entryId: entry.id,
            employeeId: entry.employeeId,
            amountMinor: entry.netMinor,
            baseAmountMinor: baseAmount,
            status: 'INITIATED',
          },
        });
      }
      const updatedPeriod = await tx.payrollPeriod.updateMany({
        where: {
          id: period.id,
          organizationId: context.user.organizationId,
          version: current.version,
          status: 'FINALIZED',
        },
        data: { status: 'PAYMENT_IN_PROGRESS', version: { increment: 1 } },
      });
      if (updatedPeriod.count !== 1) {
        throw payrollError(409, 'concurrent_update', 'Payroll period changed; reload and retry');
      }
      await recordPayrollAudit(tx, {
        context,
        branchId: period.branchId,
        action: PAYROLL_AUDIT_ACTIONS.paymentBatchInitiated,
        entityType: 'payroll_payment_batch',
        entityId: batch.id,
        details: {
          periodId: period.id,
          totalMinor,
          currencyCode: period.currencyCode,
          paymentMethodId: input.paymentMethodId,
          note: 'Payment confirmation and finance ledger posting are deferred',
        },
      });
      const full = await tx.payrollPaymentBatch.findUniqueOrThrow({
        where: { id: batch.id },
        include: paymentBatchInclude,
      });
      return {
        batch: full,
        idempotent: false,
        currencyPrecision: currency.precision,
        basePrecision: baseCurrency.precision,
      };
    }),
  );
}

export async function cancelPayrollPaymentBatch(
  context: AuthContext,
  batchId: string,
  input: BatchActionInput,
) {
  assertPermission(context, PAYROLL_PERMISSIONS.paymentInitiate);
  const batch = await withSqliteRetry(() =>
    prisma.payrollPaymentBatch.findFirst({
      where: { id: batchId, organizationId: context.user.organizationId },
      include: { period: true },
    }),
  );
  if (!batch) throw payrollError(404, 'payment_batch_not_found', 'Payment batch was not found');
  await requireBranch(context, batch.branchId);
  if (batch.status !== 'INITIATED') {
    throw payrollError(
      409,
      'invalid_transition',
      'Only an initiated payment batch can be cancelled',
    );
  }
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      await tx.payrollPayment.updateMany({
        where: { organizationId: context.user.organizationId, batchId: batch.id },
        data: { status: 'CANCELLED' },
      });
      const updated = await tx.payrollPaymentBatch.update({
        where: { id: batch.id },
        data: {
          status: 'CANCELLED',
          cancelledBy: context.user.id,
          cancelledAt: new Date(),
          cancelReason: input.reason,
        },
        include: paymentBatchInclude,
      });
      if (batch.period.status === 'PAYMENT_IN_PROGRESS') {
        await tx.payrollPeriod.updateMany({
          where: {
            id: batch.periodId,
            organizationId: context.user.organizationId,
            version: batch.period.version,
            status: 'PAYMENT_IN_PROGRESS',
          },
          data: { status: 'FINALIZED', version: { increment: 1 } },
        });
      }
      await recordPayrollAudit(tx, {
        context,
        branchId: batch.branchId,
        action: PAYROLL_AUDIT_ACTIONS.paymentBatchCancelled,
        entityType: 'payroll_payment_batch',
        entityId: batch.id,
        details: { reason: input.reason, totalMinor: batch.totalMinor },
      });
      return updated;
    }),
  );
}
