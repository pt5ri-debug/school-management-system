import 'server-only';
import type { z } from 'zod';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import type { payrollAdjustmentActionSchema, payrollAdjustmentCreateSchema } from './schemas';
import {
  accessibleBranchIds,
  assertPermission,
  getCurrencyMetadata,
  getPayrollPeriod,
  pageParams,
  parseAmount,
  payrollError,
  recordPayrollAudit,
  requireBranch,
} from './shared';
import {
  PAYROLL_ADJUSTMENT_TRANSITIONS,
  PAYROLL_AUDIT_ACTIONS,
  PAYROLL_PERMISSIONS,
  type PayrollAdjustmentStatus,
} from './constants';

type AdjustmentCreateInput = z.infer<typeof payrollAdjustmentCreateSchema>;
type AdjustmentActionInput = z.infer<typeof payrollAdjustmentActionSchema>;

export const adjustmentInclude = {
  employee: { select: { id: true, employeeNumber: true, nameEn: true, nameAr: true } },
  component: true,
  period: true,
  branch: true,
} as const;

export async function listPayrollAdjustments(
  context: AuthContext,
  query: {
    branchId?: string;
    periodId?: string;
    employeeId?: string;
    status?: string;
    page?: number;
    pageSize?: number;
  } = {},
) {
  assertPermission(context, PAYROLL_PERMISSIONS.adjustmentManage);
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  const { skip, take, page, pageSize } = pageParams(query.page, query.pageSize);
  const where = {
    organizationId: context.user.organizationId,
    branchId: { in: branchIds },
    ...(query.periodId ? { periodId: query.periodId } : {}),
    ...(query.employeeId ? { employeeId: query.employeeId } : {}),
    ...(query.status ? { status: query.status } : {}),
  };
  const [adjustments, total] = await Promise.all([
    withSqliteRetry(() =>
      prisma.payrollAdjustment.findMany({
        where,
        include: adjustmentInclude,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
    ),
    withSqliteRetry(() => prisma.payrollAdjustment.count({ where })),
  ]);
  return { adjustments, total, page, pageSize };
}

export async function createPayrollAdjustment(context: AuthContext, input: AdjustmentCreateInput) {
  assertPermission(context, PAYROLL_PERMISSIONS.adjustmentManage);
  const period = await getPayrollPeriod(context, input.periodId);
  if (!['DRAFT', 'RETURNED', 'UNDER_REVIEW', 'APPROVED'].includes(period.status)) {
    throw payrollError(409, 'period_not_editable', 'Adjustments cannot be added to this period');
  }
  const existing = await withSqliteRetry(() =>
    prisma.payrollAdjustment.findUnique({
      where: {
        organizationId_idempotencyKey: {
          organizationId: context.user.organizationId,
          idempotencyKey: input.idempotencyKey,
        },
      },
      include: adjustmentInclude,
    }),
  );
  if (existing) {
    if (
      existing.periodId !== input.periodId ||
      existing.employeeId !== input.employeeId ||
      existing.adjustmentType !== input.adjustmentType
    ) {
      throw payrollError(
        409,
        'idempotency_conflict',
        'The idempotency key was already used for a different adjustment',
      );
    }
    return { adjustment: existing, idempotent: true };
  }
  const employee = await withSqliteRetry(() =>
    prisma.hrEmployee.findFirst({
      where: {
        id: input.employeeId,
        organizationId: context.user.organizationId,
        branchId: period.branchId,
        isActive: true,
      },
    }),
  );
  if (!employee) {
    throw payrollError(404, 'employee_not_found', 'Employee was not found in this branch');
  }
  const currencyCode = input.currencyCode ?? period.currencyCode;
  if (currencyCode !== period.currencyCode) {
    throw payrollError(
      400,
      'currency_mismatch',
      'Adjustment currency must match the payroll period currency',
    );
  }
  const currency = await getCurrencyMetadata(prisma, context.user.organizationId, currencyCode);
  const amountMinor = parseAmount(input.amount, currency.precision);
  if (amountMinor <= 0) {
    throw payrollError(400, 'invalid_amount', 'Adjustment amount must be greater than zero');
  }
  if (input.attachmentId) {
    const attachment = await withSqliteRetry(() =>
      prisma.attachment.findFirst({
        where: { id: input.attachmentId ?? undefined, organizationId: context.user.organizationId },
      }),
    );
    if (!attachment) throw payrollError(404, 'attachment_not_found', 'Attachment was not found');
  }
  if (input.componentId) {
    const component = await withSqliteRetry(() =>
      prisma.payrollComponent.findFirst({
        where: { id: input.componentId ?? undefined, organizationId: context.user.organizationId },
      }),
    );
    if (!component) throw payrollError(404, 'component_not_found', 'Component was not found');
  }
  const status = input.submit ? 'SUBMITTED' : 'DRAFT';
  const adjustment = await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const created = await tx.payrollAdjustment.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: period.branchId,
          periodId: period.id,
          employeeId: employee.id,
          componentId: input.componentId ?? null,
          adjustmentType: input.adjustmentType,
          amountMinor,
          currencyCode,
          reason: input.reason,
          status,
          requestedBy: context.user.id,
          attachmentId: input.attachmentId ?? null,
          idempotencyKey: input.idempotencyKey,
          createdBy: context.user.id,
        },
        include: adjustmentInclude,
      });
      await recordPayrollAudit(tx, {
        context,
        branchId: period.branchId,
        action: PAYROLL_AUDIT_ACTIONS.adjustmentCreated,
        entityType: 'payroll_adjustment',
        entityId: created.id,
        details: {
          periodId: period.id,
          employeeId: employee.id,
          adjustmentType: created.adjustmentType,
          amountMinor,
          status,
        },
      });
      return created;
    }),
  );
  return { adjustment, idempotent: false };
}

export async function transitionPayrollAdjustment(
  context: AuthContext,
  adjustmentId: string,
  input: AdjustmentActionInput,
) {
  const adjustment = await withSqliteRetry(() =>
    prisma.payrollAdjustment.findFirst({
      where: { id: adjustmentId, organizationId: context.user.organizationId },
      include: { period: true },
    }),
  );
  if (!adjustment) {
    throw payrollError(404, 'adjustment_not_found', 'Payroll adjustment was not found');
  }
  await requireBranch(context, adjustment.branchId);
  const nextStatus: PayrollAdjustmentStatus =
    input.action === 'SUBMIT'
      ? 'SUBMITTED'
      : input.action === 'APPROVE'
        ? 'APPROVED'
        : input.action === 'REJECT'
          ? 'REJECTED'
          : 'CANCELLED';
  if (input.action === 'APPROVE' || input.action === 'REJECT') {
    assertPermission(context, PAYROLL_PERMISSIONS.adjustmentApprove);
  } else {
    assertPermission(context, PAYROLL_PERMISSIONS.adjustmentManage);
  }
  const allowed = PAYROLL_ADJUSTMENT_TRANSITIONS[adjustment.status as PayrollAdjustmentStatus];
  if (!allowed?.includes(nextStatus)) {
    throw payrollError(409, 'invalid_transition', 'Adjustment cannot move to the requested status');
  }
  if (input.action === 'REJECT' && !input.reason) {
    throw payrollError(400, 'reason_required', 'A rejection reason is required');
  }
  if (input.action === 'CANCEL' && !input.reason) {
    throw payrollError(400, 'reason_required', 'A cancellation reason is required');
  }
  if (
    input.action === 'APPROVE' &&
    ['FINALIZED', 'PAYMENT_IN_PROGRESS', 'PAID', 'CANCELLED'].includes(adjustment.period.status)
  ) {
    throw payrollError(409, 'period_not_editable', 'Payroll period is no longer editable');
  }
  const updated = await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const row = await tx.payrollAdjustment.update({
        where: { id: adjustment.id },
        data: {
          status: nextStatus,
          ...(nextStatus === 'APPROVED'
            ? { approvedBy: context.user.id, approvedAt: new Date() }
            : {}),
          updatedBy: context.user.id,
        },
        include: adjustmentInclude,
      });
      await recordPayrollAudit(tx, {
        context,
        branchId: adjustment.branchId,
        action:
          nextStatus === 'APPROVED'
            ? PAYROLL_AUDIT_ACTIONS.adjustmentApproved
            : nextStatus === 'REJECTED'
              ? PAYROLL_AUDIT_ACTIONS.adjustmentRejected
              : nextStatus === 'CANCELLED'
                ? PAYROLL_AUDIT_ACTIONS.adjustmentCancelled
                : PAYROLL_AUDIT_ACTIONS.adjustmentCreated,
        entityType: 'payroll_adjustment',
        entityId: adjustment.id,
        details: {
          fromStatus: adjustment.status,
          toStatus: nextStatus,
          reason: input.reason ?? null,
        },
      });
      return row;
    }),
  );
  return updated;
}
