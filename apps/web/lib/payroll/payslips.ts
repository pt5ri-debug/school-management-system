import 'server-only';
import type { z } from 'zod';
import type { Prisma } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import type { payslipActionSchema } from './schemas';
import {
  accessibleBranchIds,
  assertPermission,
  getEmployeeForUser,
  nextPayrollNumber,
  payrollError,
  recordPayrollAudit,
  requireBranch,
  type PayrollClient,
} from './shared';
import { PAYROLL_AUDIT_ACTIONS, PAYROLL_PERMISSIONS } from './constants';

type PayslipActionInput = z.infer<typeof payslipActionSchema>;

export const payslipInclude = {
  employee: {
    include: { branch: true, department: true, jobTitle: true },
  },
  period: true,
  branch: true,
  entry: {
    include: {
      components: { orderBy: { sortOrder: 'asc' as const } },
      inputs: { orderBy: { referenceDate: 'asc' as const } },
    },
  },
  events: { orderBy: { createdAt: 'desc' as const } },
} as const;

export async function createPayslipForEntry(
  client: PayrollClient,
  context: AuthContext,
  period: { id: string; organizationId: string; branchId: string; code: string },
  entry: {
    id: string;
    employeeId: string;
    currencyCode: string;
    basicMinor: number;
    allowancesMinor: number;
    additionsMinor: number;
    overtimeMinor: number;
    bonusMinor: number;
    grossMinor: number;
    deductionsMinor: number;
    netMinor: number;
  },
  prefix: string,
) {
  const existing = await client.payslip.findFirst({
    where: { organizationId: context.user.organizationId, entryId: entry.id },
  });
  if (existing) return existing;
  const reference = await nextPayrollNumber(client, {
    organizationId: context.user.organizationId,
    branchId: period.branchId,
    type: 'PAYSLIP',
    prefix,
    padding: 6,
  });
  const payslip = await client.payslip.create({
    data: {
      organizationId: context.user.organizationId,
      branchId: period.branchId,
      periodId: period.id,
      entryId: entry.id,
      employeeId: entry.employeeId,
      reference,
      currencyCode: entry.currencyCode,
      basicMinor: entry.basicMinor,
      allowancesMinor: entry.allowancesMinor,
      additionsMinor: entry.additionsMinor,
      overtimeMinor: entry.overtimeMinor,
      bonusMinor: entry.bonusMinor,
      grossMinor: entry.grossMinor,
      deductionsMinor: entry.deductionsMinor,
      netMinor: entry.netMinor,
      status: 'GENERATED',
      generatedBy: context.user.id,
      generatedAt: new Date(),
    },
  });
  await client.payslipEvent.create({
    data: {
      organizationId: context.user.organizationId,
      branchId: period.branchId,
      payslipId: payslip.id,
      action: 'GENERATED',
      actorId: context.user.id,
      reason: `Generated for payroll period ${period.code}`,
    },
  });
  await recordPayrollAudit(client, {
    context,
    branchId: period.branchId,
    action: PAYROLL_AUDIT_ACTIONS.payslipGenerated,
    entityType: 'payslip',
    entityId: payslip.id,
    details: { reference: payslip.reference, periodId: period.id, employeeId: entry.employeeId },
  });
  return payslip;
}

export async function listPayslips(
  context: AuthContext,
  query: {
    branchId?: string;
    employeeId?: string;
    periodId?: string;
    page?: number;
    pageSize?: number;
  } = {},
) {
  assertPermission(context, PAYROLL_PERMISSIONS.payslipView);
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  const page = Math.max(1, query.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 25));
  const where = {
    organizationId: context.user.organizationId,
    branchId: { in: branchIds },
    ...(query.employeeId ? { employeeId: query.employeeId } : {}),
    ...(query.periodId ? { periodId: query.periodId } : {}),
  };
  const [payslips, total] = await Promise.all([
    withSqliteRetry(() =>
      prisma.payslip.findMany({
        where,
        include: payslipInclude,
        orderBy: { generatedAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ),
    withSqliteRetry(() => prisma.payslip.count({ where })),
  ]);
  return { payslips, total, page, pageSize };
}

export async function getPayslip(context: AuthContext, payslipId: string) {
  assertPermission(context, PAYROLL_PERMISSIONS.payslipView);
  const payslip = await withSqliteRetry(() =>
    prisma.payslip.findFirst({
      where: { id: payslipId, organizationId: context.user.organizationId },
      include: payslipInclude,
    }),
  );
  if (!payslip) throw payrollError(404, 'payslip_not_found', 'Payslip was not found');
  await requireBranch(context, payslip.branchId);
  await recordPayrollAudit(prisma, {
    context,
    branchId: payslip.branchId,
    action: PAYROLL_AUDIT_ACTIONS.payslipAccessed,
    entityType: 'payslip',
    entityId: payslip.id,
  });
  return payslip;
}

export async function getMyPayslips(context: AuthContext) {
  assertPermission(context, PAYROLL_PERMISSIONS.selfView);
  const employee = await getEmployeeForUser(context);
  const payslips = await withSqliteRetry(() =>
    prisma.payslip.findMany({
      where: {
        organizationId: context.user.organizationId,
        employeeId: employee.id,
        status: { in: ['GENERATED', 'REPRINTED'] },
      },
      include: { period: true, branch: true, entry: { include: { components: true } } },
      orderBy: { generatedAt: 'desc' },
    }),
  );
  return { employee, payslips };
}

export async function getMyPayslip(context: AuthContext, payslipId: string) {
  assertPermission(context, PAYROLL_PERMISSIONS.selfView);
  const employee = await getEmployeeForUser(context);
  const payslip = await withSqliteRetry(() =>
    prisma.payslip.findFirst({
      where: {
        id: payslipId,
        organizationId: context.user.organizationId,
        employeeId: employee.id,
        status: { in: ['GENERATED', 'REPRINTED'] },
      },
      include: payslipInclude,
    }),
  );
  if (!payslip) throw payrollError(404, 'payslip_not_found', 'Payslip was not found');
  await recordPayrollAudit(prisma, {
    context,
    branchId: payslip.branchId,
    action: PAYROLL_AUDIT_ACTIONS.payslipAccessed,
    entityType: 'payslip',
    entityId: payslip.id,
    details: { selfService: true },
  });
  return payslip;
}

export async function payslipAction(
  context: AuthContext,
  payslipId: string,
  input: PayslipActionInput,
) {
  assertPermission(context, PAYROLL_PERMISSIONS.payslipGenerate);
  const payslip = await withSqliteRetry(() =>
    prisma.payslip.findFirst({
      where: { id: payslipId, organizationId: context.user.organizationId },
      include: { period: true },
    }),
  );
  if (!payslip) throw payrollError(404, 'payslip_not_found', 'Payslip was not found');
  await requireBranch(context, payslip.branchId);
  if (input.action === 'REPRINT') {
    if (!['GENERATED', 'REPRINTED'].includes(payslip.status)) {
      throw payrollError(409, 'payslip_not_reprintable', 'Payslip cannot be reprinted');
    }
    const updated = await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const row = await tx.payslip.update({
          where: { id: payslip.id },
          data: { status: 'REPRINTED', reprintCount: { increment: 1 } },
          include: payslipInclude,
        });
        await tx.payslipEvent.create({
          data: {
            organizationId: context.user.organizationId,
            branchId: payslip.branchId,
            payslipId: payslip.id,
            action: 'REPRINTED',
            actorId: context.user.id,
            reason: input.reason ?? 'Authorized reprint',
          },
        });
        await recordPayrollAudit(tx, {
          context,
          branchId: payslip.branchId,
          action: PAYROLL_AUDIT_ACTIONS.payslipReprinted,
          entityType: 'payslip',
          entityId: payslip.id,
          details: { reference: payslip.reference, reprintCount: row.reprintCount },
        });
        return row;
      }),
    );
    return updated;
  }
  if (payslip.status === 'CANCELLED' || payslip.status === 'SUPERSEDED') {
    throw payrollError(
      409,
      'payslip_not_cancellable',
      'Payslip is already cancelled or superseded',
    );
  }
  if (!input.reason)
    throw payrollError(400, 'reason_required', 'A cancellation reason is required');
  const updated = await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const row = await tx.payslip.update({
        where: { id: payslip.id },
        data: {
          status: 'CANCELLED',
          cancelledBy: context.user.id,
          cancelledAt: new Date(),
          cancelReason: input.reason,
        },
        include: payslipInclude,
      });
      await tx.payslipEvent.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: payslip.branchId,
          payslipId: payslip.id,
          action: 'CANCELLED',
          actorId: context.user.id,
          reason: input.reason,
        },
      });
      await recordPayrollAudit(tx, {
        context,
        branchId: payslip.branchId,
        action: PAYROLL_AUDIT_ACTIONS.payslipCancelled,
        entityType: 'payslip',
        entityId: payslip.id,
        details: { reference: payslip.reference, reason: input.reason },
      });
      return row;
    }),
  );
  return updated;
}

export async function getMySalary(context: AuthContext) {
  assertPermission(context, PAYROLL_PERMISSIONS.selfView);
  const employee = await getEmployeeForUser(context);
  const salary = await withSqliteRetry(() =>
    prisma.employeeSalary.findFirst({
      where: {
        organizationId: context.user.organizationId,
        employeeId: employee.id,
        status: 'ACTIVE',
      },
      include: { components: { orderBy: { sortOrder: 'asc' } }, events: true },
      orderBy: { effectiveFrom: 'desc' },
    }),
  );
  return { employee, salary };
}

export type PayslipWithRelations = Prisma.PayslipGetPayload<{ include: typeof payslipInclude }>;
