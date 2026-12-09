import 'server-only';
import type { Prisma } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import type { AuthContext } from '../security/session';
import { ownerApprovalActionSchema, ownerApprovalCreateSchema } from './schemas';
import type { z } from 'zod';
import { OWNER_AUDIT_ACTIONS, OWNER_PERMISSIONS } from './constants';
import {
  amountSnapshot,
  ensureOwnerCategories,
  ensureOwnerSettings,
  getOwnerGrant,
  nextOwnerReference,
  ownerBranchIds,
  ownerError,
  recordOwnerAudit,
  requireOwnerBranch,
  resolveOwnerCategory,
  type OwnerClient,
} from './shared';

type ApprovalCreateInput = z.input<typeof ownerApprovalCreateSchema>;
type ApprovalActionInput = z.infer<typeof ownerApprovalActionSchema>;

const COMMITTED_STATUSES = ['APPROVED', 'IN_EXECUTION', 'COMPLETED'] as const;

export type InternalApprovalInput = Partial<ApprovalCreateInput> & {
  categoryCode: string;
  branchId: string;
  requestType: string;
  descriptionEn: string;
  justification: string;
  budgetId?: string | null;
  budgetLineId?: string | null;
  sourceKey?: string | null;
  submit?: boolean;
};

function statusForLevel(level: number, requiredLevels: number): string {
  if (level >= requiredLevels) return 'PENDING_OWNER';
  if (level <= 1) return 'DEPARTMENT_REVIEW';
  if (level === 2) return 'FINANCIAL_REVIEW';
  return 'HR_REVIEW';
}

async function validateSource(
  client: OwnerClient,
  context: AuthContext,
  input: InternalApprovalInput,
): Promise<{ amountMinor?: number; currencyCode?: string; sourceKey?: string }> {
  if (!input.sourceEntityType || !input.sourceEntityId) return {};
  const organizationId = context.user.organizationId;
  if (input.sourceEntityType === 'PURCHASE_REQUISITION') {
    const requisition = await client.purchaseRequisition.findFirst({
      where: { id: input.sourceEntityId, organizationId, branchId: input.branchId },
    });
    if (!requisition)
      throw ownerError(404, 'source_not_found', 'Purchase requisition was not found');
    return {
      amountMinor: requisition.estimatedTotalMinor,
      currencyCode: requisition.currencyCode,
      sourceKey: `procurement.requisition:${requisition.id}`,
    };
  }
  if (input.sourceEntityType === 'PURCHASE_ORDER') {
    const order = await client.purchaseOrder.findFirst({
      where: { id: input.sourceEntityId, organizationId, branchId: input.branchId },
    });
    if (!order) throw ownerError(404, 'source_not_found', 'Purchase order was not found');
    return {
      amountMinor: order.totalMinor,
      currencyCode: order.currencyCode,
      sourceKey: `procurement.purchase_order:${order.id}`,
    };
  }
  if (input.sourceEntityType === 'BUDGET') {
    const budget = await client.financeBudget.findFirst({
      where: { id: input.sourceEntityId, organizationId, branchId: input.branchId },
    });
    if (!budget) throw ownerError(404, 'source_not_found', 'Budget was not found');
    return {
      amountMinor: budget.totalAmountMinor,
      currencyCode: budget.currencyCode,
      sourceKey: `finance.budget:${budget.id}:submit`,
    };
  }
  if (input.sourceEntityType === 'HR_EMPLOYEE') {
    const employee = await client.hrEmployee.findFirst({
      where: { id: input.sourceEntityId, organizationId, branchId: input.branchId },
    });
    if (!employee) throw ownerError(404, 'source_not_found', 'Employee was not found');
    return { sourceKey: `hr.employee:${employee.id}:${input.requestType}` };
  }
  return {};
}

async function budgetLineSnapshot(
  client: OwnerClient,
  organizationId: string,
  branchId: string,
  budgetLineId: string,
  currencyCode: string | undefined,
  amountMinor: number | undefined,
) {
  const line = await client.financeBudgetLine.findFirst({
    where: { id: budgetLineId, organizationId, branchId },
    include: { budget: true },
  });
  if (!line) throw ownerError(404, 'budget_line_not_found', 'Budget line was not found');
  if (line.budget.status !== 'APPROVED') {
    throw ownerError(400, 'budget_not_approved', 'The budget line is not approved');
  }
  if (currencyCode && line.budget.currencyCode !== currencyCode) {
    throw ownerError(
      400,
      'budget_currency_mismatch',
      'Request currency must match the budget currency',
    );
  }
  const committed = await client.ownerApprovalRequest.aggregate({
    where: {
      organizationId,
      budgetLineId: line.id,
      status: { in: [...COMMITTED_STATUSES] },
    },
    _sum: { amountMinor: true },
  });
  const available = line.amountMinor - (committed._sum.amountMinor ?? 0);
  return {
    line,
    budget: line.budget,
    available,
    overrun: amountMinor !== undefined && amountMinor > available,
  };
}

async function createInTransaction(
  client: OwnerClient,
  context: AuthContext,
  input: InternalApprovalInput,
) {
  await requireOwnerBranch(context, input.branchId);
  const organizationId = context.user.organizationId;
  await ensureOwnerCategories(client, organizationId, context.user.id);
  const category = await resolveOwnerCategory(
    client,
    organizationId,
    input.categoryCode,
    context.user.id,
  );
  if (!category.isActive)
    throw ownerError(400, 'category_inactive', 'Approval category is inactive');

  const source = await validateSource(client, context, input);
  const amountMinor = input.amountMinor ?? source.amountMinor;
  const currencyCode = input.currencyCode ?? source.currencyCode;
  const sourceKey = input.sourceKey ?? source.sourceKey ?? null;

  if (
    category.requiresBudget &&
    input.sourceEntityType !== 'BUDGET' &&
    input.sourceEntityType !== 'BUDGET_TRANSFER'
  ) {
    if (!input.budgetLineId) {
      throw ownerError(400, 'budget_line_required', 'A budget line is required for this approval');
    }
  }

  let budgetId = input.budgetId ?? null;
  const budgetLineId = input.budgetLineId ?? null;
  let budgetAvailableMinor: number | null = null;
  let budgetOverrun = false;
  if (budgetLineId) {
    if (amountMinor === undefined || amountMinor === null) {
      throw ownerError(400, 'amount_required', 'An amount is required for a budgeted request');
    }
    const snapshot = await budgetLineSnapshot(
      client,
      organizationId,
      input.branchId,
      budgetLineId,
      currencyCode,
      amountMinor,
    );
    budgetId = snapshot.budget.id;
    budgetAvailableMinor = snapshot.available;
    budgetOverrun = snapshot.overrun;
  }

  if (
    category.requiresConfidential &&
    !hasPermission(context, OWNER_PERMISSIONS.approvalConfidentialView)
  ) {
    // Creating a confidential request is allowed for authorized HR users; viewing is separately gated.
  }

  const effectiveDate = new Date();
  const money =
    amountMinor === undefined || amountMinor === null
      ? null
      : await amountSnapshot(client, {
          context,
          branchId: input.branchId,
          amountMinor,
          currencyCode,
          effectiveDate,
        });

  const reference = await nextOwnerReference(client, organizationId, 'owner-approval', 'OAR');
  const submit = input.submit !== false;
  const status = submit ? statusForLevel(1, category.requiredLevels) : 'DRAFT';

  const request = await client.ownerApprovalRequest.create({
    data: {
      organizationId,
      branchId: input.branchId,
      categoryId: category.id,
      reference,
      requestType: input.requestType,
      sourceModule: input.sourceModule ?? null,
      sourceEntityType: input.sourceEntityType ?? null,
      sourceEntityId: input.sourceEntityId ?? null,
      sourceKey,
      requestedBy: context.user.id,
      departmentId: input.departmentId ?? null,
      subjectEmployeeId: input.subjectEmployeeId ?? null,
      descriptionEn: input.descriptionEn,
      descriptionAr: input.descriptionAr ?? null,
      justification: input.justification,
      amountMinor: amountMinor ?? null,
      currencyCode: money?.currencyCode ?? null,
      exchangeRateSnapshotId: money?.exchangeRateSnapshotId ?? null,
      exchangeRate: money?.exchangeRate ?? null,
      baseAmountMinor: money?.baseAmountMinor ?? null,
      budgetId,
      budgetLineId,
      budgetAvailableMinor,
      budgetOverrun,
      status,
      requiredLevels: category.requiredLevels,
      currentLevel: submit ? 1 : 0,
      submittedAt: submit ? effectiveDate : null,
      dueDate: input.dueDate instanceof Date ? input.dueDate : null,
      createdBy: context.user.id,
      updatedBy: context.user.id,
    },
  });

  if (submit) {
    await client.ownerApprovalAction.create({
      data: {
        organizationId,
        branchId: request.branchId,
        requestId: request.id,
        action: 'SUBMIT',
        actorId: context.user.id,
        fromStatus: 'DRAFT',
        toStatus: status,
        reason: input.justification,
      },
    });
    await recordOwnerAudit(client, {
      context,
      branchId: request.branchId,
      action: OWNER_AUDIT_ACTIONS.approvalSubmitted,
      entityType: 'owner_approval_request',
      entityId: request.id,
      details: { reference, category: category.code, amountMinor: amountMinor ?? null },
    });
  }
  await recordOwnerAudit(client, {
    context,
    branchId: request.branchId,
    action: OWNER_AUDIT_ACTIONS.approvalCreated,
    entityType: 'owner_approval_request',
    entityId: request.id,
    details: { reference, category: category.code, status },
  });
  return request;
}

export async function createApprovalRequest(context: AuthContext, input: ApprovalCreateInput) {
  if (!hasPermission(context, OWNER_PERMISSIONS.approvalCreate)) {
    throw ownerError(403, 'forbidden', 'You cannot create approval requests');
  }
  const requestId = await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const request = await createInTransaction(tx, context, input);
      return request.id;
    }),
  );
  return getApprovalRequestById(context, requestId);
}

export async function createApprovalRequestInTransaction(
  client: OwnerClient,
  context: AuthContext,
  input: InternalApprovalInput,
) {
  return createInTransaction(client, context, input);
}

export async function listApprovalRequests(
  context: AuthContext,
  filters: {
    page: number;
    pageSize: number;
    status?: string;
    categoryCode?: string;
    branchId?: string;
    q?: string;
  },
) {
  if (
    !hasPermission(context, OWNER_PERMISSIONS.approvalView) &&
    !hasPermission(context, OWNER_PERMISSIONS.oversightView)
  ) {
    throw ownerError(403, 'forbidden', 'You cannot view approval requests');
  }
  const branches = await ownerBranchIds(context);
  const confidential = hasPermission(context, OWNER_PERMISSIONS.approvalConfidentialView);
  const where: Prisma.OwnerApprovalRequestWhereInput = {
    organizationId: context.user.organizationId,
    branchId: filters.branchId ? filters.branchId : { in: branches },
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.categoryCode ? { category: { code: filters.categoryCode } } : {}),
    ...(confidential ? {} : { category: { requiresConfidential: false } }),
    ...(filters.q
      ? {
          OR: [
            { reference: { contains: filters.q } },
            { descriptionEn: { contains: filters.q } },
            { descriptionAr: { contains: filters.q } },
            { requestType: { contains: filters.q } },
          ],
        }
      : {}),
  };
  const [total, items] = await Promise.all([
    withSqliteRetry(() => prisma.ownerApprovalRequest.count({ where })),
    withSqliteRetry(() =>
      prisma.ownerApprovalRequest.findMany({
        where,
        include: {
          category: true,
          branch: { select: { id: true, code: true, nameEn: true, nameAr: true } },
          requestedByUser: { select: { id: true, nameEn: true, nameAr: true, email: true } },
          budgetLine: { select: { id: true, code: true, nameEn: true, nameAr: true } },
          execution: true,
        },
        orderBy: [{ submittedAt: 'desc' }, { createdAt: 'desc' }],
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

export async function getApprovalRequestById(context: AuthContext, id: string) {
  if (
    !hasPermission(context, OWNER_PERMISSIONS.approvalView) &&
    !hasPermission(context, OWNER_PERMISSIONS.oversightView)
  ) {
    throw ownerError(403, 'forbidden', 'You cannot view approval requests');
  }
  const request = await withSqliteRetry(() =>
    prisma.ownerApprovalRequest.findFirst({
      where: { id, organizationId: context.user.organizationId },
      include: {
        category: true,
        branch: true,
        requestedByUser: { select: { id: true, nameEn: true, nameAr: true, email: true } },
        decidedByUser: { select: { id: true, nameEn: true, nameAr: true, email: true } },
        department: { select: { id: true, code: true, nameEn: true, nameAr: true } },
        subjectEmployee: { select: { id: true, employeeNumber: true, nameEn: true, nameAr: true } },
        budget: {
          select: { id: true, nameEn: true, nameAr: true, fiscalYear: true, version: true },
        },
        budgetLine: true,
        execution: true,
        actions: {
          include: { actor: { select: { id: true, nameEn: true, nameAr: true, email: true } } },
          orderBy: { createdAt: 'asc' },
        },
      },
    }),
  );
  if (!request) throw ownerError(404, 'not_found', 'Approval request was not found');
  await requireOwnerBranch(context, request.branchId);
  if (
    request.category.requiresConfidential &&
    request.requestedBy !== context.user.id &&
    !hasPermission(context, OWNER_PERMISSIONS.approvalConfidentialView)
  ) {
    throw ownerError(403, 'confidential_required', 'Confidential approval access is required');
  }
  return request;
}

interface ApproverResolution {
  kind: 'OWNER' | 'DELEGATE';
  delegationId?: string;
  delegatorUserId?: string;
}

async function resolveApprover(
  client: OwnerClient,
  context: AuthContext,
  request: {
    categoryId: string;
    requestType: string;
    branchId: string;
    amountMinor: number | null;
    currencyCode: string | null;
  },
): Promise<ApproverResolution> {
  if (!hasPermission(context, OWNER_PERMISSIONS.approvalDecide)) {
    throw ownerError(403, 'forbidden', 'You cannot decide approval requests');
  }
  const grant = await getOwnerGrant(client, context.user.organizationId, context.user.id);
  if (grant?.isActive && !grant.revokedAt && context.allBranches) {
    return { kind: 'OWNER' };
  }

  const now = new Date();
  const delegations = await client.ownerDelegation.findMany({
    where: {
      organizationId: context.user.organizationId,
      delegateUserId: context.user.id,
      isActive: true,
      revokedAt: null,
      startsAt: { lte: now },
      OR: [{ categoryId: request.categoryId }, { categoryId: null }],
      AND: [
        {
          OR: [{ requestType: null }, { requestType: request.requestType }],
        },
        {
          OR: [{ allBranches: true }, { branchId: null }, { branchId: request.branchId }],
        },
      ],
    },
    orderBy: { startsAt: 'desc' },
  });
  if (delegations.length === 0) {
    const expired = await client.ownerDelegation.findFirst({
      where: {
        organizationId: context.user.organizationId,
        delegateUserId: context.user.id,
        isActive: true,
        revokedAt: null,
        endsAt: { lt: now },
      },
    });
    if (expired) throw ownerError(403, 'delegation_expired', 'The delegation has expired');
    throw ownerError(403, 'owner_authority_required', 'Owner authority or delegation is required');
  }
  for (const delegation of delegations) {
    if (delegation.endsAt.getTime() <= now.getTime()) {
      throw ownerError(403, 'delegation_expired', 'The delegation has expired');
    }
    if (delegation.maxAmountMinor !== null) {
      if (request.amountMinor === null) {
        throw ownerError(403, 'delegation_amount_required', 'The delegation requires an amount');
      }
      if (request.amountMinor > delegation.maxAmountMinor) {
        throw ownerError(
          403,
          'delegation_limit_exceeded',
          'The delegation amount limit is exceeded',
        );
      }
    }
    if (
      delegation.currencyCode &&
      request.currencyCode &&
      delegation.currencyCode !== request.currencyCode
    ) {
      throw ownerError(
        403,
        'delegation_currency_mismatch',
        'The delegation currency does not match',
      );
    }
    const delegatorGrant = await getOwnerGrant(
      client,
      context.user.organizationId,
      delegation.delegatorUserId,
    );
    if (!delegatorGrant?.isActive || delegatorGrant.revokedAt) {
      continue;
    }
    return {
      kind: 'DELEGATE',
      delegationId: delegation.id,
      delegatorUserId: delegation.delegatorUserId,
    };
  }
  throw ownerError(403, 'owner_authority_required', 'Owner authority or delegation is required');
}

async function assertNotSelfApproval(
  client: OwnerClient,
  context: AuthContext,
  request: { requestedBy: string },
  reason: string | null | undefined,
) {
  if (request.requestedBy !== context.user.id) return false;
  const settings = await ensureOwnerSettings(client, context.user.organizationId, context.user.id);
  if (settings.segregationOfDuties && !settings.allowSelfApproval) {
    throw ownerError(403, 'segregation_of_duties', 'The requester cannot approve this request');
  }
  if (settings.segregationOfDuties && settings.allowSelfApproval && !reason) {
    throw ownerError(
      400,
      'self_approval_reason_required',
      'A reason is required for the configured self-approval exception',
    );
  }
  return settings.segregationOfDuties;
}

async function applyApprovedSource(
  client: OwnerClient,
  context: AuthContext,
  request: {
    id: string;
    sourceEntityType: string | null;
    sourceEntityId: string | null;
    branchId: string;
  },
  reason: string | null,
) {
  if (request.sourceEntityType === 'BUDGET' && request.sourceEntityId) {
    const budget = await client.financeBudget.findFirst({
      where: { id: request.sourceEntityId, organizationId: context.user.organizationId },
    });
    if (budget) {
      await client.financeBudget.update({
        where: { organizationId_id: { organizationId: budget.organizationId, id: budget.id } },
        data: { status: 'APPROVED', approvedBy: context.user.id, approvedAt: new Date() },
      });
      if (budget.parentBudgetId) {
        await client.financeBudget.updateMany({
          where: {
            organizationId: budget.organizationId,
            id: budget.parentBudgetId,
            status: 'APPROVED',
          },
          data: { status: 'SUPERSEDED' },
        });
      }
      await client.financeBudgetEvent.create({
        data: {
          organizationId: budget.organizationId,
          branchId: budget.branchId,
          budgetId: budget.id,
          action: 'APPROVED',
          actorId: context.user.id,
          fromStatus: budget.status,
          toStatus: 'APPROVED',
          reason,
        },
      });
    }
  }
  if (request.sourceEntityType === 'BUDGET_TRANSFER' && request.sourceEntityId) {
    const transfer = await client.financeBudgetTransfer.findFirst({
      where: { id: request.sourceEntityId, organizationId: context.user.organizationId },
      include: { budget: true, fromLine: true, toLine: true },
    });
    if (transfer && transfer.status !== 'APPROVED') {
      await client.financeBudgetTransfer.update({
        where: { organizationId_id: { organizationId: transfer.organizationId, id: transfer.id } },
        data: { status: 'APPROVED', approvedBy: context.user.id, approvedAt: new Date() },
      });
      await client.financeBudgetLine.update({
        where: {
          organizationId_id: { organizationId: transfer.organizationId, id: transfer.fromLineId },
        },
        data: { amountMinor: { decrement: transfer.amountMinor } },
      });
      await client.financeBudgetLine.update({
        where: {
          organizationId_id: { organizationId: transfer.organizationId, id: transfer.toLineId },
        },
        data: { amountMinor: { increment: transfer.amountMinor } },
      });
      await client.financeBudgetEvent.create({
        data: {
          organizationId: transfer.organizationId,
          branchId: transfer.branchId,
          budgetId: transfer.budgetId,
          action: 'TRANSFER_APPROVED',
          actorId: context.user.id,
          fromStatus: transfer.status,
          toStatus: 'APPROVED',
          amountMinor: transfer.amountMinor,
          reason,
        },
      });
    }
  }
}

async function applyRejectedSource(
  client: OwnerClient,
  context: AuthContext,
  request: { sourceEntityType: string | null; sourceEntityId: string | null },
  reason: string | null,
) {
  if (request.sourceEntityType === 'BUDGET_TRANSFER' && request.sourceEntityId) {
    const transfer = await client.financeBudgetTransfer.findFirst({
      where: { id: request.sourceEntityId, organizationId: context.user.organizationId },
    });
    if (transfer) {
      await client.financeBudgetTransfer.update({
        where: { organizationId_id: { organizationId: transfer.organizationId, id: transfer.id } },
        data: { status: 'REJECTED', rejectionReason: reason },
      });
    }
  }
  if (request.sourceEntityType === 'BUDGET' && request.sourceEntityId) {
    const budget = await client.financeBudget.findFirst({
      where: { id: request.sourceEntityId, organizationId: context.user.organizationId },
    });
    if (budget) {
      await client.financeBudget.update({
        where: { organizationId_id: { organizationId: budget.organizationId, id: budget.id } },
        data: { status: 'DRAFT' },
      });
    }
  }
}

export async function performApprovalAction(
  context: AuthContext,
  requestId: string,
  input: ApprovalActionInput,
) {
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const request = await tx.ownerApprovalRequest.findFirst({
        where: { id: requestId, organizationId: context.user.organizationId },
        include: { category: true },
      });
      if (!request) throw ownerError(404, 'not_found', 'Approval request was not found');
      await requireOwnerBranch(context, request.branchId);

      const now = new Date();
      const fromStatus = request.status;
      let toStatus = request.status;
      let delegationId: string | null = null;
      let selfApprovalException = false;

      if (input.action === 'SUBMIT') {
        if (!['DRAFT', 'RETURNED_FOR_CORRECTION'].includes(request.status)) {
          throw ownerError(
            409,
            'invalid_status',
            'Only draft or returned requests can be submitted',
          );
        }
        if (
          request.requestedBy !== context.user.id &&
          !hasPermission(context, OWNER_PERMISSIONS.approvalCreate)
        ) {
          throw ownerError(403, 'forbidden', 'You cannot submit this request');
        }
        toStatus = statusForLevel(1, request.requiredLevels);
        await tx.ownerApprovalRequest.update({
          where: { organizationId_id: { organizationId: request.organizationId, id: request.id } },
          data: { status: toStatus, currentLevel: 1, submittedAt: now, updatedBy: context.user.id },
        });
      } else if (input.action === 'REVIEW') {
        if (!hasPermission(context, OWNER_PERMISSIONS.approvalReview)) {
          throw ownerError(403, 'forbidden', 'You cannot review approval requests');
        }
        if (!['DEPARTMENT_REVIEW', 'FINANCIAL_REVIEW', 'HR_REVIEW'].includes(request.status)) {
          throw ownerError(409, 'invalid_status', 'The request is not in a review stage');
        }
        const nextLevel = request.currentLevel + 1;
        toStatus = statusForLevel(nextLevel, request.requiredLevels);
        await tx.ownerApprovalRequest.update({
          where: { organizationId_id: { organizationId: request.organizationId, id: request.id } },
          data: { status: toStatus, currentLevel: nextLevel, updatedBy: context.user.id },
        });
      } else if (
        input.action === 'APPROVE' ||
        input.action === 'REJECT' ||
        input.action === 'RETURN' ||
        input.action === 'REQUEST_INFO'
      ) {
        if (request.status !== 'PENDING_OWNER') {
          throw ownerError(409, 'invalid_status', 'Only pending owner requests can be decided');
        }
        const approver = await resolveApprover(tx, context, request);
        delegationId = approver.delegationId ?? null;
        selfApprovalException = await assertNotSelfApproval(
          tx,
          context,
          request,
          input.reason ?? null,
        );
        if (input.action === 'APPROVE' && request.budgetOverrun) {
          if (!input.budgetOverrideReason) {
            throw ownerError(
              400,
              'budget_override_reason_required',
              'A reason is required to approve an over-budget request',
            );
          }
        }
        if (input.action === 'APPROVE') {
          toStatus = 'APPROVED';
          const updated = await tx.ownerApprovalRequest.updateMany({
            where: {
              id: request.id,
              organizationId: request.organizationId,
              status: 'PENDING_OWNER',
            },
            data: {
              status: 'APPROVED',
              decisionBy: context.user.id,
              decisionAt: now,
              decisionReason: input.reason ?? input.budgetOverrideReason ?? null,
              updatedBy: context.user.id,
            },
          });
          if (updated.count !== 1)
            throw ownerError(409, 'already_decided', 'The request was already decided');
          await applyApprovedSource(tx, context, request, input.reason ?? null);
        } else if (input.action === 'REJECT') {
          if (!input.reason)
            throw ownerError(400, 'reason_required', 'A rejection reason is required');
          toStatus = 'REJECTED';
          const updated = await tx.ownerApprovalRequest.updateMany({
            where: {
              id: request.id,
              organizationId: request.organizationId,
              status: 'PENDING_OWNER',
            },
            data: {
              status: 'REJECTED',
              decisionBy: context.user.id,
              decisionAt: now,
              decisionReason: input.reason,
              updatedBy: context.user.id,
            },
          });
          if (updated.count !== 1)
            throw ownerError(409, 'already_decided', 'The request was already decided');
          await applyRejectedSource(tx, context, request, input.reason);
        } else if (input.action === 'RETURN') {
          if (!input.reason)
            throw ownerError(400, 'reason_required', 'A return reason is required');
          toStatus = 'RETURNED_FOR_CORRECTION';
          await tx.ownerApprovalRequest.update({
            where: {
              organizationId_id: { organizationId: request.organizationId, id: request.id },
            },
            data: {
              status: toStatus,
              returnReason: input.reason,
              decisionBy: context.user.id,
              decisionAt: now,
              updatedBy: context.user.id,
            },
          });
        } else {
          if (!input.reason)
            throw ownerError(400, 'reason_required', 'An information request reason is required');
          toStatus = 'PENDING_OWNER';
          await tx.ownerApprovalRequest.update({
            where: {
              organizationId_id: { organizationId: request.organizationId, id: request.id },
            },
            data: { infoRequested: input.reason, updatedBy: context.user.id },
          });
        }
      } else if (input.action === 'ESCALATE') {
        if (!hasPermission(context, OWNER_PERMISSIONS.approvalEscalate)) {
          throw ownerError(403, 'forbidden', 'You cannot escalate approval requests');
        }
        if (['COMPLETED', 'CANCELLED', 'REJECTED'].includes(request.status)) {
          throw ownerError(409, 'invalid_status', 'The request cannot be escalated');
        }
        toStatus = request.status;
        await tx.ownerApprovalRequest.update({
          where: { organizationId_id: { organizationId: request.organizationId, id: request.id } },
          data: {
            dueDate: request.dueDate ?? new Date(now.getTime() + 86_400_000),
            updatedBy: context.user.id,
          },
        });
      } else if (input.action === 'EXECUTE') {
        if (!hasPermission(context, OWNER_PERMISSIONS.approvalExecute)) {
          throw ownerError(403, 'forbidden', 'You cannot record execution');
        }
        if (request.status !== 'APPROVED') {
          throw ownerError(409, 'invalid_status', 'Only approved requests can be executed');
        }
        if (!input.executedAmountMinor || !input.executionReference) {
          throw ownerError(
            400,
            'execution_details_required',
            'Execution amount and reference are required',
          );
        }
        if (request.amountMinor !== null && input.executedAmountMinor > request.amountMinor) {
          throw ownerError(
            400,
            'execution_exceeds_approval',
            'Execution cannot exceed the approved amount',
          );
        }
        const existing = await tx.ownerApprovalExecution.findUnique({
          where: { requestId: request.id },
        });
        if (existing) throw ownerError(409, 'already_executed', 'Execution was already recorded');
        await tx.ownerApprovalExecution.create({
          data: {
            organizationId: request.organizationId,
            branchId: request.branchId,
            requestId: request.id,
            executedAmountMinor: input.executedAmountMinor,
            currencyCode:
              request.currencyCode ??
              (await tx.organization.findUniqueOrThrow({ where: { id: request.organizationId } }))
                .baseCurrencyCode,
            executedAt: input.executionDate ?? now,
            executedBy: context.user.id,
            reference: input.executionReference,
            notes: input.reason ?? null,
          },
        });
        toStatus = 'IN_EXECUTION';
        await tx.ownerApprovalRequest.update({
          where: { organizationId_id: { organizationId: request.organizationId, id: request.id } },
          data: { status: toStatus, updatedBy: context.user.id },
        });
      } else if (input.action === 'COMPLETE') {
        if (
          !hasPermission(context, OWNER_PERMISSIONS.approvalDecide) &&
          !hasPermission(context, OWNER_PERMISSIONS.approvalExecute)
        ) {
          throw ownerError(403, 'forbidden', 'You cannot complete approval requests');
        }
        if (!['APPROVED', 'IN_EXECUTION'].includes(request.status)) {
          throw ownerError(
            409,
            'invalid_status',
            'Only approved or executing requests can be completed',
          );
        }
        const settings = await ensureOwnerSettings(tx, request.organizationId, context.user.id);
        if (settings.requireExecutionProof && !input.completionEvidence) {
          throw ownerError(400, 'completion_evidence_required', 'Completion evidence is required');
        }
        toStatus = 'COMPLETED';
        await tx.ownerApprovalRequest.update({
          where: { organizationId_id: { organizationId: request.organizationId, id: request.id } },
          data: {
            status: toStatus,
            decisionReason: input.completionEvidence ?? request.decisionReason,
            updatedBy: context.user.id,
          },
        });
      } else if (input.action === 'CANCEL') {
        if (
          !hasPermission(context, OWNER_PERMISSIONS.approvalDecide) &&
          request.requestedBy !== context.user.id
        ) {
          throw ownerError(403, 'forbidden', 'You cannot cancel this request');
        }
        if (['COMPLETED', 'REJECTED', 'CANCELLED'].includes(request.status)) {
          throw ownerError(409, 'invalid_status', 'The request cannot be cancelled');
        }
        toStatus = 'CANCELLED';
        await tx.ownerApprovalRequest.update({
          where: { organizationId_id: { organizationId: request.organizationId, id: request.id } },
          data: {
            status: toStatus,
            decisionReason: input.reason ?? null,
            updatedBy: context.user.id,
          },
        });
      }

      await tx.ownerApprovalAction.create({
        data: {
          organizationId: request.organizationId,
          branchId: request.branchId,
          requestId: request.id,
          action: input.action,
          actorId: context.user.id,
          delegationId,
          reason: input.reason ?? input.budgetOverrideReason ?? null,
          fromStatus,
          toStatus,
          metadataJson: input.budgetOverrideReason
            ? JSON.stringify({ budgetOverrideReason: input.budgetOverrideReason })
            : null,
        },
      });
      if (selfApprovalException) {
        await tx.ownerApprovalAction.create({
          data: {
            organizationId: request.organizationId,
            branchId: request.branchId,
            requestId: request.id,
            action: 'SELF_APPROVAL_EXCEPTION',
            actorId: context.user.id,
            reason: input.reason ?? null,
            fromStatus,
            toStatus,
          },
        });
        await recordOwnerAudit(tx, {
          context,
          branchId: request.branchId,
          action: OWNER_AUDIT_ACTIONS.selfApprovalException,
          entityType: 'owner_approval_request',
          entityId: request.id,
          details: { reason: input.reason ?? null },
        });
      }
      const auditAction =
        input.action === 'APPROVE'
          ? OWNER_AUDIT_ACTIONS.approvalApproved
          : input.action === 'REJECT'
            ? OWNER_AUDIT_ACTIONS.approvalRejected
            : input.action === 'RETURN'
              ? OWNER_AUDIT_ACTIONS.approvalReturned
              : input.action === 'REQUEST_INFO'
                ? OWNER_AUDIT_ACTIONS.approvalInfoRequested
                : input.action === 'EXECUTE'
                  ? OWNER_AUDIT_ACTIONS.approvalExecuted
                  : input.action === 'COMPLETE'
                    ? OWNER_AUDIT_ACTIONS.approvalCompleted
                    : input.action === 'CANCEL'
                      ? OWNER_AUDIT_ACTIONS.approvalCancelled
                      : input.action === 'REVIEW'
                        ? OWNER_AUDIT_ACTIONS.approvalReviewed
                        : input.action === 'ESCALATE'
                          ? OWNER_AUDIT_ACTIONS.approvalEscalated
                          : OWNER_AUDIT_ACTIONS.approvalSubmitted;
      await recordOwnerAudit(tx, {
        context,
        branchId: request.branchId,
        action: auditAction,
        entityType: 'owner_approval_request',
        entityId: request.id,
        details: { fromStatus, toStatus, reason: input.reason ?? null, delegationId },
      });
      return request.id;
    }),
  ).then((id) => getApprovalRequestById(context, id));
}
