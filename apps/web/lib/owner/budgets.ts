import 'server-only';
import type { Prisma } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import type { AuthContext } from '../security/session';
import type { z } from 'zod';
import type { ownerBudgetCreateSchema, ownerBudgetTransferSchema } from './schemas';
import { OWNER_AUDIT_ACTIONS, OWNER_PERMISSIONS } from './constants';
import { createApprovalRequestInTransaction } from './approvals';
import {
  getEnabledCurrency,
  ownerBranchIds,
  ownerError,
  recordOwnerAudit,
  requireOwnerBranch,
  type OwnerClient,
} from './shared';

type BudgetCreateInput = z.infer<typeof ownerBudgetCreateSchema>;
type BudgetTransferInput = z.infer<typeof ownerBudgetTransferSchema>;

const COMMITTED = ['APPROVED', 'IN_EXECUTION', 'COMPLETED'] as const;

function assertBudgetManage(context: AuthContext) {
  if (!hasPermission(context, OWNER_PERMISSIONS.budgetManage)) {
    throw ownerError(403, 'forbidden', 'You cannot manage budgets');
  }
}

function assertBudgetView(context: AuthContext) {
  if (
    !hasPermission(context, OWNER_PERMISSIONS.budgetView) &&
    !hasPermission(context, OWNER_PERMISSIONS.oversightView)
  ) {
    throw ownerError(403, 'forbidden', 'You cannot view budgets');
  }
}

export async function createBudget(context: AuthContext, input: BudgetCreateInput) {
  assertBudgetManage(context);
  await requireOwnerBranch(context, input.branchId);
  const codes = new Set<string>();
  for (const line of input.lines) {
    if (codes.has(line.code))
      throw ownerError(400, 'duplicate_line', 'Budget line codes must be unique');
    codes.add(line.code);
  }
  const total = input.lines.reduce((sum, line) => sum + line.amountMinor, 0);
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      await getEnabledCurrency(tx, context.user.organizationId, input.currencyCode);
      const budget = await tx.financeBudget.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          academicYearId: input.academicYearId ?? null,
          fiscalYear: input.fiscalYear,
          nameEn: input.nameEn,
          nameAr: input.nameAr,
          currencyCode: input.currencyCode,
          totalAmountMinor: total,
          status: 'DRAFT',
          notes: input.notes ?? null,
          createdBy: context.user.id,
          updatedBy: context.user.id,
          lines: {
            create: input.lines.map((line, index) => ({
              branchId: input.branchId,
              code: line.code,
              nameEn: line.nameEn,
              nameAr: line.nameAr,
              amountMinor: line.amountMinor,
              sortOrder: index,
              notes: line.notes ?? null,
            })),
          },
        },
        include: { lines: true },
      });
      await tx.financeBudgetEvent.create({
        data: {
          organizationId: budget.organizationId,
          branchId: budget.branchId,
          budgetId: budget.id,
          action: 'CREATED',
          actorId: context.user.id,
          toStatus: 'DRAFT',
          amountMinor: total,
        },
      });
      await recordOwnerAudit(tx, {
        context,
        branchId: budget.branchId,
        action: OWNER_AUDIT_ACTIONS.budgetCreated,
        entityType: 'finance_budget',
        entityId: budget.id,
        details: { total, fiscalYear: budget.fiscalYear, version: budget.version },
      });
      return budget;
    }),
  );
}

export async function listBudgets(
  context: AuthContext,
  filters: {
    page: number;
    pageSize: number;
    status?: string;
    branchId?: string;
    fiscalYear?: number;
  },
) {
  assertBudgetView(context);
  const branches = await ownerBranchIds(context);
  const where: Prisma.FinanceBudgetWhereInput = {
    organizationId: context.user.organizationId,
    branchId: filters.branchId ?? { in: branches },
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.fiscalYear ? { fiscalYear: filters.fiscalYear } : {}),
  };
  const [total, items] = await Promise.all([
    withSqliteRetry(() => prisma.financeBudget.count({ where })),
    withSqliteRetry(() =>
      prisma.financeBudget.findMany({
        where,
        include: {
          branch: { select: { id: true, code: true, nameEn: true, nameAr: true } },
          lines: { orderBy: { sortOrder: 'asc' } },
          parent: { select: { id: true, version: true, status: true } },
        },
        orderBy: [{ fiscalYear: 'desc' }, { version: 'desc' }],
        skip: (filters.page - 1) * filters.pageSize,
        take: filters.pageSize,
      }),
    ),
  ]);
  return {
    items,
    meta: {
      total,
      page: filters.page,
      pageSize: filters.pageSize,
      pageCount: Math.ceil(total / filters.pageSize),
    },
  };
}

async function lineUsage(client: OwnerClient, organizationId: string, lineIds: string[]) {
  if (lineIds.length === 0) return new Map<string, { committed: number; actual: number }>();
  const requests = await client.ownerApprovalRequest.findMany({
    where: {
      organizationId,
      budgetLineId: { in: lineIds },
      status: { in: [...COMMITTED] },
    },
    select: {
      budgetLineId: true,
      amountMinor: true,
      execution: { select: { executedAmountMinor: true } },
    },
  });
  const map = new Map<string, { committed: number; actual: number }>();
  for (const id of lineIds) map.set(id, { committed: 0, actual: 0 });
  for (const request of requests) {
    if (!request.budgetLineId) continue;
    const entry = map.get(request.budgetLineId);
    if (!entry) continue;
    entry.committed += request.amountMinor ?? 0;
    entry.actual += request.execution?.executedAmountMinor ?? 0;
  }
  return map;
}

export async function getBudget(context: AuthContext, budgetId: string) {
  assertBudgetView(context);
  const budget = await withSqliteRetry(() =>
    prisma.financeBudget.findFirst({
      where: { id: budgetId, organizationId: context.user.organizationId },
      include: {
        branch: true,
        academicYear: { select: { id: true, name: true, startsOn: true, endsOn: true } },
        lines: { orderBy: { sortOrder: 'asc' } },
        transfers: { orderBy: { createdAt: 'desc' } },
        approvalRequests: {
          select: { id: true, reference: true, status: true, amountMinor: true, submittedAt: true },
          orderBy: { createdAt: 'desc' },
        },
        events: { orderBy: { createdAt: 'desc' }, take: 100 },
      },
    }),
  );
  if (!budget) throw ownerError(404, 'not_found', 'Budget was not found');
  await requireOwnerBranch(context, budget.branchId);
  const usage = await lineUsage(
    prisma,
    budget.organizationId,
    budget.lines.map((line) => line.id),
  );
  const lines = budget.lines.map((line) => {
    const entry = usage.get(line.id) ?? { committed: 0, actual: 0 };
    return {
      ...line,
      committedMinor: entry.committed,
      actualMinor: entry.actual,
      availableMinor: line.amountMinor - entry.committed,
    };
  });
  return {
    ...budget,
    lines,
    totals: {
      approvedMinor: budget.totalAmountMinor,
      committedMinor: lines.reduce((sum, line) => sum + line.committedMinor, 0),
      actualMinor: lines.reduce((sum, line) => sum + line.actualMinor, 0),
      availableMinor: lines.reduce((sum, line) => sum + line.availableMinor, 0),
    },
  };
}

export async function submitBudget(context: AuthContext, budgetId: string) {
  assertBudgetManage(context);
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const budget = await tx.financeBudget.findFirst({
        where: { id: budgetId, organizationId: context.user.organizationId },
        include: { lines: true },
      });
      if (!budget) throw ownerError(404, 'not_found', 'Budget was not found');
      await requireOwnerBranch(context, budget.branchId);
      if (budget.status !== 'DRAFT')
        throw ownerError(409, 'invalid_status', 'Only draft budgets can be submitted');
      if (budget.lines.length === 0)
        throw ownerError(400, 'empty_budget', 'A budget needs at least one line');
      const total = budget.lines.reduce((sum, line) => sum + line.amountMinor, 0);
      if (total !== budget.totalAmountMinor) {
        throw ownerError(400, 'budget_total_mismatch', 'Budget total does not match its lines');
      }
      const categoryCode = budget.parentBudgetId ? 'BUDGET_REVISION' : 'ANNUAL_BUDGET';
      const request = await createApprovalRequestInTransaction(tx, context, {
        categoryCode,
        branchId: budget.branchId,
        requestType: categoryCode,
        descriptionEn: `${budget.nameEn} (${budget.fiscalYear}, v${budget.version})`,
        descriptionAr: budget.nameAr,
        justification: budget.notes ?? 'Budget submitted for owner approval',
        amountMinor: total,
        currencyCode: budget.currencyCode,
        sourceModule: 'FINANCE',
        sourceEntityType: 'BUDGET',
        sourceEntityId: budget.id,
        sourceKey: `finance.budget:${budget.id}:submit`,
        submit: true,
      });
      await tx.financeBudget.update({
        where: { organizationId_id: { organizationId: budget.organizationId, id: budget.id } },
        data: { status: 'PENDING_OWNER', updatedBy: context.user.id },
      });
      await tx.financeBudgetEvent.create({
        data: {
          organizationId: budget.organizationId,
          branchId: budget.branchId,
          budgetId: budget.id,
          action: 'SUBMITTED',
          actorId: context.user.id,
          fromStatus: budget.status,
          toStatus: 'PENDING_OWNER',
          amountMinor: total,
          metadataJson: JSON.stringify({ approvalRequestId: request.id }),
        },
      });
      await recordOwnerAudit(tx, {
        context,
        branchId: budget.branchId,
        action: OWNER_AUDIT_ACTIONS.budgetSubmitted,
        entityType: 'finance_budget',
        entityId: budget.id,
        details: { approvalRequestId: request.id, total },
      });
      return { budgetId: budget.id, approvalRequestId: request.id, status: 'PENDING_OWNER' };
    }),
  );
}

export async function reviseBudget(context: AuthContext, budgetId: string) {
  assertBudgetManage(context);
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const parent = await tx.financeBudget.findFirst({
        where: { id: budgetId, organizationId: context.user.organizationId },
        include: { lines: { orderBy: { sortOrder: 'asc' } } },
      });
      if (!parent) throw ownerError(404, 'not_found', 'Budget was not found');
      await requireOwnerBranch(context, parent.branchId);
      if (parent.status !== 'APPROVED')
        throw ownerError(409, 'invalid_status', 'Only approved budgets can be revised');
      const latest = await tx.financeBudget.findFirst({
        where: {
          organizationId: parent.organizationId,
          branchId: parent.branchId,
          fiscalYear: parent.fiscalYear,
        },
        orderBy: { version: 'desc' },
      });
      const version = (latest?.version ?? parent.version) + 1;
      const budget = await tx.financeBudget.create({
        data: {
          organizationId: parent.organizationId,
          branchId: parent.branchId,
          academicYearId: parent.academicYearId,
          parentBudgetId: parent.id,
          version,
          fiscalYear: parent.fiscalYear,
          nameEn: parent.nameEn,
          nameAr: parent.nameAr,
          currencyCode: parent.currencyCode,
          totalAmountMinor: parent.totalAmountMinor,
          status: 'DRAFT',
          notes: parent.notes,
          createdBy: context.user.id,
          updatedBy: context.user.id,
          lines: {
            create: parent.lines.map((line) => ({
              organizationId: parent.organizationId,
              branchId: parent.branchId,
              code: line.code,
              nameEn: line.nameEn,
              nameAr: line.nameAr,
              amountMinor: line.amountMinor,
              sortOrder: line.sortOrder,
              notes: line.notes,
            })),
          },
        },
        include: { lines: true },
      });
      await tx.financeBudgetEvent.create({
        data: {
          organizationId: parent.organizationId,
          branchId: parent.branchId,
          budgetId: budget.id,
          action: 'REVISION_CREATED',
          actorId: context.user.id,
          fromStatus: parent.status,
          toStatus: 'DRAFT',
          amountMinor: parent.totalAmountMinor,
          metadataJson: JSON.stringify({ parentBudgetId: parent.id }),
        },
      });
      await recordOwnerAudit(tx, {
        context,
        branchId: budget.branchId,
        action: OWNER_AUDIT_ACTIONS.budgetRevisionCreated,
        entityType: 'finance_budget',
        entityId: budget.id,
        details: { parentBudgetId: parent.id, version },
      });
      return budget;
    }),
  );
}

export async function createBudgetTransfer(
  context: AuthContext,
  budgetId: string,
  input: BudgetTransferInput,
) {
  assertBudgetManage(context);
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const budget = await tx.financeBudget.findFirst({
        where: { id: budgetId, organizationId: context.user.organizationId },
        include: { lines: true },
      });
      if (!budget) throw ownerError(404, 'not_found', 'Budget was not found');
      await requireOwnerBranch(context, budget.branchId);
      if (budget.status !== 'APPROVED')
        throw ownerError(400, 'budget_not_approved', 'The budget is not approved');
      if (input.fromLineId === input.toLineId) {
        throw ownerError(400, 'same_line', 'Source and destination lines must differ');
      }
      const fromLine = budget.lines.find((line) => line.id === input.fromLineId);
      const toLine = budget.lines.find((line) => line.id === input.toLineId);
      if (!fromLine || !toLine)
        throw ownerError(404, 'budget_line_not_found', 'Budget line was not found');
      if (input.amountMinor > fromLine.amountMinor) {
        throw ownerError(
          400,
          'transfer_exceeds_line',
          'The transfer exceeds the source line amount',
        );
      }
      const transfer = await tx.financeBudgetTransfer.create({
        data: {
          organizationId: budget.organizationId,
          branchId: budget.branchId,
          budgetId: budget.id,
          fromLineId: fromLine.id,
          toLineId: toLine.id,
          amountMinor: input.amountMinor,
          status: 'DRAFT',
          reason: input.reason,
          requestedBy: context.user.id,
          createdBy: context.user.id,
        },
      });
      await tx.financeBudgetEvent.create({
        data: {
          organizationId: budget.organizationId,
          branchId: budget.branchId,
          budgetId: budget.id,
          action: 'TRANSFER_CREATED',
          actorId: context.user.id,
          amountMinor: input.amountMinor,
          reason: input.reason,
          metadataJson: JSON.stringify({
            transferId: transfer.id,
            fromLineId: fromLine.id,
            toLineId: toLine.id,
          }),
        },
      });
      await recordOwnerAudit(tx, {
        context,
        branchId: budget.branchId,
        action: OWNER_AUDIT_ACTIONS.budgetTransferCreated,
        entityType: 'finance_budget_transfer',
        entityId: transfer.id,
        details: { budgetId: budget.id, amountMinor: input.amountMinor },
      });
      return transfer;
    }),
  );
}

export async function submitBudgetTransfer(context: AuthContext, transferId: string) {
  assertBudgetManage(context);
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const transfer = await tx.financeBudgetTransfer.findFirst({
        where: { id: transferId, organizationId: context.user.organizationId },
        include: { budget: true, fromLine: true, toLine: true },
      });
      if (!transfer) throw ownerError(404, 'not_found', 'Budget transfer was not found');
      await requireOwnerBranch(context, transfer.branchId);
      if (transfer.status !== 'DRAFT')
        throw ownerError(409, 'invalid_status', 'Only draft transfers can be submitted');
      const request = await createApprovalRequestInTransaction(tx, context, {
        categoryCode: 'BUDGET_TRANSFER',
        branchId: transfer.branchId,
        requestType: 'BUDGET_TRANSFER',
        descriptionEn: `Budget transfer ${transfer.fromLine.code} to ${transfer.toLine.code}`,
        descriptionAr: `نقل بين بندي ${transfer.fromLine.nameAr} و${transfer.toLine.nameAr}`,
        justification: transfer.reason,
        amountMinor: transfer.amountMinor,
        currencyCode: transfer.budget.currencyCode,
        budgetId: transfer.budgetId,
        sourceModule: 'FINANCE',
        sourceEntityType: 'BUDGET_TRANSFER',
        sourceEntityId: transfer.id,
        sourceKey: `finance.budget_transfer:${transfer.id}:submit`,
        submit: true,
      });
      await tx.financeBudgetTransfer.update({
        where: { organizationId_id: { organizationId: transfer.organizationId, id: transfer.id } },
        data: { status: 'SUBMITTED' },
      });
      await recordOwnerAudit(tx, {
        context,
        branchId: transfer.branchId,
        action: OWNER_AUDIT_ACTIONS.budgetTransferSubmitted,
        entityType: 'finance_budget_transfer',
        entityId: transfer.id,
        details: { approvalRequestId: request.id },
      });
      return { transferId: transfer.id, approvalRequestId: request.id, status: 'SUBMITTED' };
    }),
  );
}

export async function getConsolidatedBudget(context: AuthContext, fiscalYear: number) {
  assertBudgetView(context);
  const branches = await ownerBranchIds(context);
  const budgets = await withSqliteRetry(() =>
    prisma.financeBudget.findMany({
      where: {
        organizationId: context.user.organizationId,
        branchId: { in: branches },
        fiscalYear,
        status: 'APPROVED',
      },
      include: {
        branch: { select: { id: true, code: true, nameEn: true, nameAr: true } },
        lines: true,
      },
      orderBy: { branchId: 'asc' },
    }),
  );
  const usage = await lineUsage(
    prisma,
    context.user.organizationId,
    budgets.flatMap((budget) => budget.lines.map((line) => line.id)),
  );
  return budgets.map((budget) => {
    const totals = budget.lines.reduce(
      (acc, line) => {
        const entry = usage.get(line.id) ?? { committed: 0, actual: 0 };
        acc.approvedMinor += line.amountMinor;
        acc.committedMinor += entry.committed;
        acc.actualMinor += entry.actual;
        return acc;
      },
      { approvedMinor: 0, committedMinor: 0, actualMinor: 0 },
    );
    return {
      ...budget,
      totals: { ...totals, availableMinor: totals.approvedMinor - totals.committedMinor },
    };
  });
}
