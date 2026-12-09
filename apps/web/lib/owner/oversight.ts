import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import type { AuthContext } from '../security/session';
import { OWNER_PERMISSIONS } from './constants';
import { getConsolidatedBudget } from './budgets';
import { ownerBranchIds, ownerError, recordOwnerAudit, requireOwnerAuthority } from './shared';
import { OWNER_AUDIT_ACTIONS } from './constants';

const PENDING_STATUSES = ['DEPARTMENT_REVIEW', 'FINANCIAL_REVIEW', 'HR_REVIEW', 'PENDING_OWNER'];
const DELAYED_DAYS = 7;

export async function getOwnerOversight(context: AuthContext, fiscalYear?: number) {
  await requireOwnerAuthority(context, OWNER_PERMISSIONS.oversightView);
  const organizationId = context.user.organizationId;
  const branches = await ownerBranchIds(context);
  const year = fiscalYear ?? new Date().getUTCFullYear();
  const delayedBefore = new Date(Date.now() - DELAYED_DAYS * 86_400_000);

  const [
    approvalStatuses,
    pendingByModule,
    recentPending,
    delayedCount,
    decisions,
    decisionOverdue,
    delegations,
    alerts,
    budgetRows,
  ] = await Promise.all([
    withSqliteRetry(() =>
      prisma.ownerApprovalRequest.groupBy({
        by: ['status'],
        where: { organizationId, branchId: { in: branches } },
        _count: { _all: true },
      }),
    ),
    withSqliteRetry(() =>
      prisma.ownerApprovalRequest.findMany({
        where: { organizationId, branchId: { in: branches }, status: { in: PENDING_STATUSES } },
        select: { category: { select: { module: true } } },
      }),
    ),
    withSqliteRetry(() =>
      prisma.ownerApprovalRequest.findMany({
        where: {
          organizationId,
          branchId: { in: branches },
          status: { in: PENDING_STATUSES },
        },
        include: {
          category: true,
          branch: { select: { id: true, code: true, nameEn: true, nameAr: true } },
          requestedByUser: { select: { id: true, nameEn: true, nameAr: true, email: true } },
        },
        orderBy: [{ submittedAt: 'asc' }, { createdAt: 'asc' }],
        take: 20,
      }),
    ),
    withSqliteRetry(() =>
      prisma.ownerApprovalRequest.count({
        where: {
          organizationId,
          branchId: { in: branches },
          status: { in: PENDING_STATUSES },
          submittedAt: { lt: delayedBefore },
        },
      }),
    ),
    withSqliteRetry(() =>
      prisma.ownerDecision.findMany({
        where: {
          organizationId,
          OR: [{ branchId: { in: branches } }, { allBranches: true }, { branchId: null }],
        },
        select: { status: true, dueDate: true, completedAt: true, issuedAt: true },
      }),
    ),
    withSqliteRetry(() =>
      prisma.ownerDecision.count({
        where: {
          organizationId,
          OR: [{ branchId: { in: branches } }, { allBranches: true }, { branchId: null }],
          status: { in: ['ISSUED', 'ACKNOWLEDGED', 'IN_PROGRESS'] },
          dueDate: { lt: new Date() },
        },
      }),
    ),
    withSqliteRetry(() =>
      prisma.ownerDelegation.count({
        where: {
          organizationId,
          OR: [{ branchId: { in: branches } }, { allBranches: true }, { branchId: null }],
          isActive: true,
          revokedAt: null,
          startsAt: { lte: new Date() },
          endsAt: { gt: new Date() },
        },
      }),
    ),
    withSqliteRetry(() =>
      prisma.operationalAlert.count({
        where: {
          organizationId,
          status: { in: ['OPEN', 'ACKNOWLEDGED'] },
          OR: [{ branchId: { in: branches } }, { branchId: null }],
        },
      }),
    ),
    hasPermission(context, OWNER_PERMISSIONS.budgetView)
      ? getConsolidatedBudget(context, year)
      : Promise.resolve([]),
  ]);

  const counts = Object.fromEntries(approvalStatuses.map((row) => [row.status, row._count._all]));
  const moduleCounts = new Map<string, number>();
  for (const row of pendingByModule) {
    const module = row.category.module;
    moduleCounts.set(module, (moduleCounts.get(module) ?? 0) + 1);
  }
  const pendingApprovals = PENDING_STATUSES.reduce((sum, status) => sum + (counts[status] ?? 0), 0);
  const completedDecisions = decisions.filter((decision) => decision.status === 'COMPLETED').length;
  const activeDecisions = decisions.filter(
    (decision) => !['COMPLETED', 'CANCELLED'].includes(decision.status),
  ).length;
  const budgetTotals = budgetRows.reduce(
    (acc, row) => {
      acc.approvedMinor += row.totals.approvedMinor;
      acc.committedMinor += row.totals.committedMinor;
      acc.actualMinor += row.totals.actualMinor;
      acc.availableMinor += row.totals.availableMinor;
      return acc;
    },
    { approvedMinor: 0, committedMinor: 0, actualMinor: 0, availableMinor: 0 },
  );

  return {
    fiscalYear: year,
    generatedAt: new Date(),
    approvals: {
      pending: pendingApprovals,
      approved: counts.APPROVED ?? 0,
      rejected: counts.REJECTED ?? 0,
      delayed: delayedCount,
      returned: counts.RETURNED_FOR_CORRECTION ?? 0,
      inExecution: counts.IN_EXECUTION ?? 0,
      completed: counts.COMPLETED ?? 0,
      byModule: Object.fromEntries(moduleCounts),
      recentPending,
    },
    budgets: {
      ...budgetTotals,
      byBranch: budgetRows.map((row) => ({
        branch: row.branch,
        approvedMinor: row.totals.approvedMinor,
        committedMinor: row.totals.committedMinor,
        actualMinor: row.totals.actualMinor,
        availableMinor: row.totals.availableMinor,
      })),
    },
    decisions: {
      total: decisions.length,
      active: activeDecisions,
      completed: completedDecisions,
      overdue: decisionOverdue,
      completionRate:
        decisions.length === 0 ? 0 : Math.round((completedDecisions / decisions.length) * 100),
    },
    delegations: { active: delegations },
    operationalExceptions: alerts,
  };
}

export async function getOwnerHistory(
  context: AuthContext,
  filters: { page: number; pageSize: number; type?: 'APPROVAL' | 'DECISION' | 'BUDGET' },
) {
  await requireOwnerAuthority(context, OWNER_PERMISSIONS.reportView);
  const branches = await ownerBranchIds(context);
  const skip = (filters.page - 1) * filters.pageSize;
  if (filters.type === 'DECISION') {
    const [total, items] = await Promise.all([
      withSqliteRetry(() =>
        prisma.ownerDecisionEvent.count({
          where: {
            organizationId: context.user.organizationId,
            decision: {
              OR: [{ branchId: { in: branches } }, { allBranches: true }, { branchId: null }],
            },
          },
        }),
      ),
      withSqliteRetry(() =>
        prisma.ownerDecisionEvent.findMany({
          where: {
            organizationId: context.user.organizationId,
            decision: {
              OR: [{ branchId: { in: branches } }, { allBranches: true }, { branchId: null }],
            },
          },
          include: {
            decision: { select: { id: true, decisionNumber: true, titleEn: true, titleAr: true } },
            actor: { select: { id: true, nameEn: true, nameAr: true, email: true } },
          },
          orderBy: { createdAt: 'desc' },
          skip,
          take: filters.pageSize,
        }),
      ),
    ]);
    return {
      type: 'DECISION' as const,
      items,
      meta: {
        total,
        page: filters.page,
        pageSize: filters.pageSize,
        pageCount: Math.ceil(total / filters.pageSize),
      },
    };
  }
  if (filters.type === 'BUDGET') {
    const [total, items] = await Promise.all([
      withSqliteRetry(() =>
        prisma.financeBudgetEvent.count({
          where: { organizationId: context.user.organizationId, branchId: { in: branches } },
        }),
      ),
      withSqliteRetry(() =>
        prisma.financeBudgetEvent.findMany({
          where: { organizationId: context.user.organizationId, branchId: { in: branches } },
          include: {
            budget: {
              select: { id: true, nameEn: true, nameAr: true, fiscalYear: true, version: true },
            },
            actor: { select: { id: true, nameEn: true, nameAr: true, email: true } },
          },
          orderBy: { createdAt: 'desc' },
          skip,
          take: filters.pageSize,
        }),
      ),
    ]);
    return {
      type: 'BUDGET' as const,
      items,
      meta: {
        total,
        page: filters.page,
        pageSize: filters.pageSize,
        pageCount: Math.ceil(total / filters.pageSize),
      },
    };
  }
  const [total, items] = await Promise.all([
    withSqliteRetry(() =>
      prisma.ownerApprovalAction.count({
        where: { organizationId: context.user.organizationId, branchId: { in: branches } },
      }),
    ),
    withSqliteRetry(() =>
      prisma.ownerApprovalAction.findMany({
        where: { organizationId: context.user.organizationId, branchId: { in: branches } },
        include: {
          request: { select: { id: true, reference: true, requestType: true, status: true } },
          actor: { select: { id: true, nameEn: true, nameAr: true, email: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: filters.pageSize,
      }),
    ),
  ]);
  return {
    type: 'APPROVAL' as const,
    items,
    meta: {
      total,
      page: filters.page,
      pageSize: filters.pageSize,
      pageCount: Math.ceil(total / filters.pageSize),
    },
  };
}

function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value);
  return `"${text.replaceAll('"', '""')}"`;
}

export async function exportOwnerOversightCsv(context: AuthContext, fiscalYear?: number) {
  if (!hasPermission(context, OWNER_PERMISSIONS.reportExport)) {
    throw ownerError(403, 'forbidden', 'You cannot export owner reports');
  }
  const data = await getOwnerOversight(context, fiscalYear);
  const rows: string[][] = [
    ['Metric', 'Value'],
    ['Fiscal year', String(data.fiscalYear)],
    ['Pending approvals', String(data.approvals.pending)],
    ['Approved approvals', String(data.approvals.approved)],
    ['Rejected approvals', String(data.approvals.rejected)],
    ['Delayed approvals', String(data.approvals.delayed)],
    ['Approved budget minor', String(data.budgets.approvedMinor)],
    ['Committed budget minor', String(data.budgets.committedMinor)],
    ['Actual budget minor', String(data.budgets.actualMinor)],
    ['Available budget minor', String(data.budgets.availableMinor)],
    ['Decisions', String(data.decisions.total)],
    ['Completed decisions', String(data.decisions.completed)],
    ['Overdue decisions', String(data.decisions.overdue)],
    ['Decision completion rate', `${data.decisions.completionRate}%`],
    ['Active delegations', String(data.delegations.active)],
    ['Operational exceptions', String(data.operationalExceptions)],
  ];
  await recordOwnerAudit(prisma, {
    context,
    action: OWNER_AUDIT_ACTIONS.reportExported,
    entityType: 'owner_report',
    entityId: `oversight-${data.fiscalYear}`,
    details: { fiscalYear: data.fiscalYear },
  });
  return rows.map((row) => row.map(csvCell).join(',')).join('\n');
}
