import 'server-only';
import type { z } from 'zod';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import type { AuthContext } from '../security/session';
import type { employeeSalaryActionSchema, employeeSalarySchema } from './schemas';
import {
  accessibleBranchIds,
  addDays,
  assertPermission,
  dateOnly,
  getCurrencyMetadata,
  parseAmount,
  payrollError,
  recordPayrollAudit,
  requireBranch,
} from './shared';
import { PAYROLL_AUDIT_ACTIONS, PAYROLL_PERMISSIONS } from './constants';

type SalaryInput = z.infer<typeof employeeSalarySchema>;
type SalaryActionInput = z.infer<typeof employeeSalaryActionSchema>;

export const employeeSalaryInclude = {
  employee: {
    include: {
      branch: true,
      department: true,
      jobTitle: true,
      employmentStatus: true,
    },
  },
  structure: true,
  components: { include: { component: true }, orderBy: { sortOrder: 'asc' as const } },
  events: { orderBy: { createdAt: 'desc' as const } },
} as const;

export async function listEmployeeSalaries(
  context: AuthContext,
  query: { branchId?: string; employeeId?: string; page?: number; pageSize?: number } = {},
) {
  assertPermission(context, PAYROLL_PERMISSIONS.salaryView);
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  const page = Math.max(1, query.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 25));
  const where = {
    organizationId: context.user.organizationId,
    branchId: { in: branchIds },
    ...(query.employeeId ? { employeeId: query.employeeId } : {}),
  };
  const [salaries, total] = await Promise.all([
    withSqliteRetry(() =>
      prisma.employeeSalary.findMany({
        where,
        include: employeeSalaryInclude,
        orderBy: [{ effectiveFrom: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ),
    withSqliteRetry(() => prisma.employeeSalary.count({ where })),
  ]);
  return { salaries, total, page, pageSize };
}

export async function getEmployeeSalary(context: AuthContext, salaryId: string) {
  assertPermission(context, PAYROLL_PERMISSIONS.salaryView);
  const salary = await withSqliteRetry(() =>
    prisma.employeeSalary.findFirst({
      where: { id: salaryId, organizationId: context.user.organizationId },
      include: employeeSalaryInclude,
    }),
  );
  if (!salary) throw payrollError(404, 'salary_not_found', 'Employee salary was not found');
  await requireBranch(context, salary.branchId);
  await recordPayrollAudit(prisma, {
    context,
    branchId: salary.branchId,
    action: PAYROLL_AUDIT_ACTIONS.salaryAccessed,
    entityType: 'employee_salary',
    entityId: salary.id,
  });
  return salary;
}

async function resolveSalaryComponents(
  context: AuthContext,
  currencyCode: string,
  input: SalaryInput,
) {
  const precision = (
    await getCurrencyMetadata(prisma, context.user.organizationId, currencyCode)
  ).precision;
  if (input.components && input.components.length > 0) {
    const codes = input.components.map((component) => component.code);
    if (new Set(codes).size !== codes.length) {
      throw payrollError(400, 'duplicate_component', 'A salary component can only appear once');
    }
    const componentIds = input.components
      .map((component) => component.componentId)
      .filter((id): id is string => Boolean(id));
    const catalog = componentIds.length
      ? await withSqliteRetry(() =>
          prisma.payrollComponent.findMany({
            where: { organizationId: context.user.organizationId, id: { in: componentIds } },
          }),
        )
      : [];
    if (catalog.length !== componentIds.length) {
      throw payrollError(400, 'invalid_component', 'A salary component was not found');
    }
    return input.components.map((component, index) => ({
      componentId: component.componentId ?? null,
      code: component.code,
      nameEn: component.nameEn,
      nameAr: component.nameAr,
      componentType: component.componentType,
      calculationMethod: component.calculationMethod,
      amountMinor:
        component.amount === null || component.amount === undefined
          ? null
          : parseAmount(component.amount, precision),
      rateBasisPoints: component.rateBasisPoints ?? null,
      sortOrder: component.sortOrder ?? index * 10,
    }));
  }
  const structureId = input.structureId;
  if (!structureId) return [];
  const structure = await withSqliteRetry(() =>
    prisma.salaryStructure.findFirst({
      where: {
        id: structureId,
        organizationId: context.user.organizationId,
        status: { in: ['ACTIVE', 'DRAFT'] },
      },
      include: { components: { include: { component: true }, orderBy: { sortOrder: 'asc' } } },
    }),
  );
  if (!structure) throw payrollError(404, 'structure_not_found', 'Salary structure was not found');
  if (structure.currencyCode !== currencyCode) {
    throw payrollError(
      400,
      'currency_mismatch',
      'Salary structure currency must match the employee salary currency',
    );
  }
  return structure.components.map((component) => ({
    componentId: component.componentId,
    code: component.component.code,
    nameEn: component.component.nameEn,
    nameAr: component.component.nameAr,
    componentType: component.component.componentType,
    calculationMethod: component.calculationMethod,
    amountMinor: component.amountMinor,
    rateBasisPoints: component.rateBasisPoints,
    sortOrder: component.sortOrder,
  }));
}

export async function assignEmployeeSalary(context: AuthContext, input: SalaryInput) {
  if (!hasPermission(context, PAYROLL_PERMISSIONS.salaryModify)) {
    throw payrollError(403, 'forbidden', 'You cannot modify employee salaries');
  }
  const employee = await withSqliteRetry(() =>
    prisma.hrEmployee.findFirst({
      where: { id: input.employeeId, organizationId: context.user.organizationId },
      include: { branch: true, department: true, jobTitle: true },
    }),
  );
  if (!employee) throw payrollError(404, 'employee_not_found', 'Employee was not found');
  await requireBranch(context, employee.branchId);
  if (input.effectiveTo && input.effectiveTo < input.effectiveFrom) {
    throw payrollError(400, 'invalid_dates', 'Effective end date must follow the start date');
  }
  const currency = await getCurrencyMetadata(
    prisma,
    context.user.organizationId,
    input.currencyCode,
  );
  const basicMinor = parseAmount(input.basicSalary, currency.precision);
  if (basicMinor <= 0) {
    throw payrollError(400, 'invalid_salary', 'Basic salary must be greater than zero');
  }
  const components = await resolveSalaryComponents(context, input.currencyCode, input);
  const from = dateOnly(input.effectiveFrom);
  const to = input.effectiveTo ? dateOnly(input.effectiveTo) : null;
  const closePrevious = input.closePrevious ?? true;

  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const overlaps = await tx.employeeSalary.findMany({
        where: {
          organizationId: context.user.organizationId,
          employeeId: employee.id,
          status: { in: ['ACTIVE', 'SUSPENDED'] },
          effectiveFrom: { lte: to ?? new Date('9999-12-31T00:00:00.000Z') },
          OR: [{ effectiveTo: null }, { effectiveTo: { gte: from } }],
        },
        orderBy: { effectiveFrom: 'asc' },
      });
      if (!closePrevious && overlaps.length > 0) {
        throw payrollError(409, 'overlapping_salary', 'An active salary assignment already exists');
      }
      for (const overlap of overlaps) {
        if (overlap.effectiveFrom >= from) {
          throw payrollError(
            409,
            'overlapping_salary',
            'A salary assignment starting on or after the new effective date already exists',
          );
        }
        await tx.employeeSalary.update({
          where: { id: overlap.id },
          data: { effectiveTo: addDays(from, -1), status: 'ENDED', updatedBy: context.user.id },
        });
        await tx.employeeSalaryEvent.create({
          data: {
            organizationId: context.user.organizationId,
            branchId: overlap.branchId,
            salaryId: overlap.id,
            action: 'ENDED',
            fromStatus: overlap.status,
            toStatus: 'ENDED',
            reason: 'Closed by a newer salary assignment',
            actorId: context.user.id,
          },
        });
      }
      const salary = await tx.employeeSalary.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: employee.branchId,
          employeeId: employee.id,
          structureId: input.structureId ?? null,
          currencyCode: input.currencyCode,
          basicSalaryMinor: basicMinor,
          effectiveFrom: from,
          effectiveTo: to,
          status: 'ACTIVE',
          reason: input.reason,
          approvedBy: context.user.id,
          createdBy: context.user.id,
          components: { create: components },
        },
        include: employeeSalaryInclude,
      });
      await tx.employeeSalaryEvent.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: employee.branchId,
          salaryId: salary.id,
          action: 'CREATED',
          toStatus: 'ACTIVE',
          reason: input.reason,
          actorId: context.user.id,
        },
      });
      await recordPayrollAudit(tx, {
        context,
        branchId: employee.branchId,
        action: PAYROLL_AUDIT_ACTIONS.salaryAssigned,
        entityType: 'employee_salary',
        entityId: salary.id,
        details: {
          employeeId: employee.id,
          basicSalaryMinor: basicMinor,
          currencyCode: input.currencyCode,
          effectiveFrom: from.toISOString().slice(0, 10),
        },
      });
      return salary;
    }),
  );
}

export async function employeeSalaryAction(
  context: AuthContext,
  salaryId: string,
  input: SalaryActionInput,
) {
  if (!hasPermission(context, PAYROLL_PERMISSIONS.salaryModify)) {
    throw payrollError(403, 'forbidden', 'You cannot modify employee salaries');
  }
  const salary = await withSqliteRetry(() =>
    prisma.employeeSalary.findFirst({
      where: { id: salaryId, organizationId: context.user.organizationId },
    }),
  );
  if (!salary) throw payrollError(404, 'salary_not_found', 'Employee salary was not found');
  await requireBranch(context, salary.branchId);
  if (salary.status === 'ENDED') {
    throw payrollError(409, 'salary_ended', 'An ended salary assignment cannot be changed');
  }
  if (input.action === 'SUSPEND' && salary.status !== 'ACTIVE') {
    throw payrollError(409, 'invalid_transition', 'Only an active salary can be suspended');
  }
  if (input.action === 'RESUME' && salary.status !== 'SUSPENDED') {
    throw payrollError(409, 'invalid_transition', 'Only a suspended salary can be resumed');
  }
  const nextStatus =
    input.action === 'END' ? 'ENDED' : input.action === 'SUSPEND' ? 'SUSPENDED' : 'ACTIVE';
  const effectiveDate = input.effectiveDate ? dateOnly(input.effectiveDate) : dateOnly(new Date());
  if (input.action === 'END' && effectiveDate < salary.effectiveFrom) {
    throw payrollError(400, 'invalid_date', 'End date cannot precede the salary start date');
  }
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const row = await tx.employeeSalary.update({
        where: { id: salary.id },
        data: {
          status: nextStatus,
          ...(input.action === 'END' ? { effectiveTo: effectiveDate } : {}),
          updatedBy: context.user.id,
        },
        include: employeeSalaryInclude,
      });
      await tx.employeeSalaryEvent.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: salary.branchId,
          salaryId: salary.id,
          action: input.action,
          fromStatus: salary.status,
          toStatus: nextStatus,
          reason: input.reason,
          actorId: context.user.id,
        },
      });
      await recordPayrollAudit(tx, {
        context,
        branchId: salary.branchId,
        action:
          input.action === 'SUSPEND'
            ? PAYROLL_AUDIT_ACTIONS.salarySuspended
            : input.action === 'RESUME'
              ? PAYROLL_AUDIT_ACTIONS.salaryResumed
              : PAYROLL_AUDIT_ACTIONS.salaryEnded,
        entityType: 'employee_salary',
        entityId: salary.id,
        details: { reason: input.reason, fromStatus: salary.status, toStatus: nextStatus },
      });
      return row;
    }),
  );
}

export async function getEffectiveSalary(
  context: AuthContext,
  employeeId: string,
  periodStart: Date,
  periodEnd: Date,
) {
  const salaries = await withSqliteRetry(() =>
    prisma.employeeSalary.findMany({
      where: {
        organizationId: context.user.organizationId,
        employeeId,
        status: 'ACTIVE',
        effectiveFrom: { lte: periodEnd },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: periodStart } }],
      },
      include: { components: { orderBy: { sortOrder: 'asc' } } },
      orderBy: { effectiveFrom: 'desc' },
    }),
  );
  if (salaries.length > 1) {
    throw payrollError(
      409,
      'overlapping_salary',
      'Multiple active salary assignments overlap the payroll period',
    );
  }
  return salaries[0] ?? null;
}
