import 'server-only';
import type { z } from 'zod';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import type { AuthContext } from '../security/session';
import type {
  payrollComponentSchema,
  payrollComponentUpdateSchema,
  payrollSettingsUpdateSchema,
  salaryStructureSchema,
  salaryStructureUpdateSchema,
} from './schemas';
import {
  accessibleBranchIds,
  ensurePayrollCatalogDefaults,
  getCurrencyMetadata,
  getPayrollSetting,
  isUniqueConstraintError,
  parseAmount,
  payrollError,
  recordPayrollAudit,
  requireBranch,
  resolveBranchId,
} from './shared';
import { PAYROLL_AUDIT_ACTIONS, PAYROLL_PERMISSIONS } from './constants';

type SettingsInput = z.infer<typeof payrollSettingsUpdateSchema>;
type ComponentInput = z.infer<typeof payrollComponentSchema>;
type ComponentUpdateInput = z.infer<typeof payrollComponentUpdateSchema>;
type StructureInput = z.infer<typeof salaryStructureSchema>;
type StructureUpdateInput = z.infer<typeof salaryStructureUpdateSchema>;

function requireSettingsView(context: AuthContext): void {
  if (
    !hasPermission(context, PAYROLL_PERMISSIONS.settingsManage) &&
    !hasPermission(context, PAYROLL_PERMISSIONS.dashboardView) &&
    !hasPermission(context, PAYROLL_PERMISSIONS.salaryView)
  ) {
    throw payrollError(403, 'forbidden', 'You cannot view payroll settings');
  }
}

export async function getPayrollSettings(context: AuthContext, branchId?: string) {
  requireSettingsView(context);
  const resolvedBranchId = await resolveBranchId(context, branchId);
  const setting = await getPayrollSetting(context, resolvedBranchId);
  await withSqliteRetry(() =>
    ensurePayrollCatalogDefaults(prisma, context.user.organizationId, context.user.id),
  );
  const branchIds = await accessibleBranchIds(context);
  const [branches, currencies, components, structures] = await Promise.all([
    withSqliteRetry(() =>
      prisma.branch.findMany({
        where: { organizationId: context.user.organizationId, id: { in: branchIds } },
        orderBy: { code: 'asc' },
      }),
    ),
    withSqliteRetry(() =>
      prisma.organizationCurrency.findMany({
        where: { organizationId: context.user.organizationId, isEnabled: true },
        include: { currency: true },
        orderBy: { currencyCode: 'asc' },
      }),
    ),
    withSqliteRetry(() =>
      prisma.payrollComponent.findMany({
        where: { organizationId: context.user.organizationId },
        orderBy: [{ sortOrder: 'asc' }, { code: 'asc' }],
      }),
    ),
    withSqliteRetry(() =>
      prisma.salaryStructure.findMany({
        where: { organizationId: context.user.organizationId },
        include: {
          components: {
            include: { component: true },
            orderBy: { sortOrder: 'asc' },
          },
        },
        orderBy: [{ status: 'asc' }, { code: 'asc' }],
      }),
    ),
  ]);
  return { setting, branches, currencies, components, structures };
}

export async function updatePayrollSettings(context: AuthContext, input: SettingsInput) {
  if (!hasPermission(context, PAYROLL_PERMISSIONS.settingsManage)) {
    throw payrollError(403, 'forbidden', 'You cannot manage payroll settings');
  }
  await requireBranch(context, input.branchId);
  await getCurrencyMetadata(prisma, context.user.organizationId, input.defaultCurrencyCode);
  const updated = await withSqliteRetry(() =>
    prisma.payrollSetting.upsert({
      where: {
        organizationId_branchId: {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
        },
      },
      create: {
        organizationId: context.user.organizationId,
        branchId: input.branchId,
        defaultCurrencyCode: input.defaultCurrencyCode,
        payrollFrequency: input.payrollFrequency ?? 'MONTHLY',
        payrollPrefix: input.payrollPrefix ?? 'PAY',
        payslipPrefix: input.payslipPrefix ?? 'PSL',
        paymentPrefix: input.paymentPrefix ?? 'PMT',
        workingDaysPerMonth: input.workingDaysPerMonth ?? 22,
        workingHoursPerDay: input.workingHoursPerDay ?? 8,
        roundingMode: input.roundingMode ?? 'half_up',
        cutoffDay: input.cutoffDay ?? 25,
        requireSeparateApprover: input.requireSeparateApprover ?? true,
        allowReopen: input.allowReopen ?? false,
        deductUnpaidLeave: input.deductUnpaidLeave ?? true,
        unpaidLeaveDeductionBasisPoints: input.unpaidLeaveDeductionBasisPoints ?? 10000,
        deductAbsence: input.deductAbsence ?? true,
        absenceDeductionBasisPoints: input.absenceDeductionBasisPoints ?? 10000,
        deductLateMinutes: input.deductLateMinutes ?? false,
        lateDeductionPerMinuteMinor: input.lateDeductionPerMinuteMinor ?? 0,
        deductEarlyDeparture: input.deductEarlyDeparture ?? false,
        earlyDeductionPerMinuteMinor: input.earlyDeductionPerMinuteMinor ?? 0,
        overtimeEnabled: input.overtimeEnabled ?? true,
        overtimeRateBasisPoints: input.overtimeRateBasisPoints ?? 12500,
        notes: input.notes ?? null,
        createdBy: context.user.id,
      },
      update: {
        defaultCurrencyCode: input.defaultCurrencyCode,
        ...(input.payrollFrequency === undefined
          ? {}
          : { payrollFrequency: input.payrollFrequency }),
        ...(input.payrollPrefix === undefined ? {} : { payrollPrefix: input.payrollPrefix }),
        ...(input.payslipPrefix === undefined ? {} : { payslipPrefix: input.payslipPrefix }),
        ...(input.paymentPrefix === undefined ? {} : { paymentPrefix: input.paymentPrefix }),
        ...(input.workingDaysPerMonth === undefined
          ? {}
          : { workingDaysPerMonth: input.workingDaysPerMonth }),
        ...(input.workingHoursPerDay === undefined
          ? {}
          : { workingHoursPerDay: input.workingHoursPerDay }),
        ...(input.roundingMode === undefined ? {} : { roundingMode: input.roundingMode }),
        ...(input.cutoffDay === undefined ? {} : { cutoffDay: input.cutoffDay }),
        ...(input.requireSeparateApprover === undefined
          ? {}
          : { requireSeparateApprover: input.requireSeparateApprover }),
        ...(input.allowReopen === undefined ? {} : { allowReopen: input.allowReopen }),
        ...(input.deductUnpaidLeave === undefined
          ? {}
          : { deductUnpaidLeave: input.deductUnpaidLeave }),
        ...(input.unpaidLeaveDeductionBasisPoints === undefined
          ? {}
          : { unpaidLeaveDeductionBasisPoints: input.unpaidLeaveDeductionBasisPoints }),
        ...(input.deductAbsence === undefined ? {} : { deductAbsence: input.deductAbsence }),
        ...(input.absenceDeductionBasisPoints === undefined
          ? {}
          : { absenceDeductionBasisPoints: input.absenceDeductionBasisPoints }),
        ...(input.deductLateMinutes === undefined
          ? {}
          : { deductLateMinutes: input.deductLateMinutes }),
        ...(input.lateDeductionPerMinuteMinor === undefined
          ? {}
          : { lateDeductionPerMinuteMinor: input.lateDeductionPerMinuteMinor }),
        ...(input.deductEarlyDeparture === undefined
          ? {}
          : { deductEarlyDeparture: input.deductEarlyDeparture }),
        ...(input.earlyDeductionPerMinuteMinor === undefined
          ? {}
          : { earlyDeductionPerMinuteMinor: input.earlyDeductionPerMinuteMinor }),
        ...(input.overtimeEnabled === undefined ? {} : { overtimeEnabled: input.overtimeEnabled }),
        ...(input.overtimeRateBasisPoints === undefined
          ? {}
          : { overtimeRateBasisPoints: input.overtimeRateBasisPoints }),
        ...(input.notes === undefined ? {} : { notes: input.notes }),
        updatedBy: context.user.id,
      },
    }),
  );
  await recordPayrollAudit(prisma, {
    context,
    branchId: input.branchId,
    action: PAYROLL_AUDIT_ACTIONS.settingsConfigured,
    entityType: 'payroll_setting',
    entityId: updated.id,
    details: { defaultCurrencyCode: updated.defaultCurrencyCode },
  });
  return updated;
}

export async function listPayrollComponents(context: AuthContext) {
  requireSettingsView(context);
  await withSqliteRetry(() =>
    ensurePayrollCatalogDefaults(prisma, context.user.organizationId, context.user.id),
  );
  return withSqliteRetry(() =>
    prisma.payrollComponent.findMany({
      where: { organizationId: context.user.organizationId },
      orderBy: [{ sortOrder: 'asc' }, { code: 'asc' }],
    }),
  );
}

export async function createPayrollComponent(context: AuthContext, input: ComponentInput) {
  if (!hasPermission(context, PAYROLL_PERMISSIONS.structureManage)) {
    throw payrollError(403, 'forbidden', 'You cannot manage salary components');
  }
  let created;
  try {
    created = await withSqliteRetry(() =>
      prisma.payrollComponent.create({
        data: {
          organizationId: context.user.organizationId,
          code: input.code,
          nameEn: input.nameEn,
          nameAr: input.nameAr,
          componentType: input.componentType,
          calculationMethod: input.calculationMethod,
          isTaxable: input.isTaxable ?? false,
          statutoryClassification: input.statutoryClassification ?? null,
          requiresApproval: input.requiresApproval ?? false,
          isActive: input.isActive ?? true,
          sortOrder: input.sortOrder ?? 0,
          createdBy: context.user.id,
        },
      }),
    );
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw payrollError(
        409,
        'duplicate_component',
        'A salary component with this code already exists',
      );
    }
    throw error;
  }
  await recordPayrollAudit(prisma, {
    context,
    branchId: null,
    action: PAYROLL_AUDIT_ACTIONS.componentCreated,
    entityType: 'payroll_component',
    entityId: created.id,
    details: { code: created.code, componentType: created.componentType },
  });
  return created;
}

export async function updatePayrollComponent(context: AuthContext, input: ComponentUpdateInput) {
  if (!hasPermission(context, PAYROLL_PERMISSIONS.structureManage)) {
    throw payrollError(403, 'forbidden', 'You cannot manage salary components');
  }
  const existing = await withSqliteRetry(() =>
    prisma.payrollComponent.findFirst({
      where: { id: input.id, organizationId: context.user.organizationId },
    }),
  );
  if (!existing) throw payrollError(404, 'component_not_found', 'Salary component was not found');
  const updated = await withSqliteRetry(() =>
    prisma.payrollComponent.update({
      where: { id: existing.id },
      data: {
        ...(input.code === undefined ? {} : { code: input.code }),
        ...(input.nameEn === undefined ? {} : { nameEn: input.nameEn }),
        ...(input.nameAr === undefined ? {} : { nameAr: input.nameAr }),
        ...(input.componentType === undefined ? {} : { componentType: input.componentType }),
        ...(input.calculationMethod === undefined
          ? {}
          : { calculationMethod: input.calculationMethod }),
        ...(input.isTaxable === undefined ? {} : { isTaxable: input.isTaxable }),
        ...(input.statutoryClassification === undefined
          ? {}
          : { statutoryClassification: input.statutoryClassification }),
        ...(input.requiresApproval === undefined
          ? {}
          : { requiresApproval: input.requiresApproval }),
        ...(input.isActive === undefined ? {} : { isActive: input.isActive }),
        ...(input.sortOrder === undefined ? {} : { sortOrder: input.sortOrder }),
        updatedBy: context.user.id,
      },
    }),
  );
  await recordPayrollAudit(prisma, {
    context,
    branchId: null,
    action: PAYROLL_AUDIT_ACTIONS.componentUpdated,
    entityType: 'payroll_component',
    entityId: updated.id,
    details: { code: updated.code, isActive: updated.isActive },
  });
  return updated;
}

async function structureComponents(
  context: AuthContext,
  currencyCode: string,
  components: StructureInput['components'],
) {
  if (!components || components.length === 0) return [];
  const precision = (await getCurrencyMetadata(prisma, context.user.organizationId, currencyCode))
    .precision;
  const componentIds = components.map((component) => component.componentId);
  if (new Set(componentIds).size !== componentIds.length) {
    throw payrollError(400, 'duplicate_component', 'A component can only appear once');
  }
  const catalog = await withSqliteRetry(() =>
    prisma.payrollComponent.findMany({
      where: { organizationId: context.user.organizationId, id: { in: componentIds } },
    }),
  );
  if (catalog.length !== componentIds.length) {
    throw payrollError(400, 'invalid_component', 'A salary component was not found');
  }
  return components.map((component, index) => {
    const catalogItem = catalog.find((item) => item.id === component.componentId);
    if (!catalogItem)
      throw payrollError(400, 'invalid_component', 'A salary component was not found');
    return {
      componentId: component.componentId,
      calculationMethod: component.calculationMethod,
      amountMinor:
        component.amount === null || component.amount === undefined
          ? null
          : parseAmount(component.amount, precision),
      rateBasisPoints: component.rateBasisPoints ?? null,
      sortOrder: component.sortOrder ?? index * 10,
    };
  });
}

export async function listSalaryStructures(context: AuthContext) {
  requireSettingsView(context);
  return withSqliteRetry(() =>
    prisma.salaryStructure.findMany({
      where: { organizationId: context.user.organizationId },
      include: {
        components: { include: { component: true }, orderBy: { sortOrder: 'asc' } },
      },
      orderBy: [{ status: 'asc' }, { code: 'asc' }],
    }),
  );
}

export async function createSalaryStructure(context: AuthContext, input: StructureInput) {
  if (!hasPermission(context, PAYROLL_PERMISSIONS.structureManage)) {
    throw payrollError(403, 'forbidden', 'You cannot manage salary structures');
  }
  if (input.effectiveTo && input.effectiveTo < input.effectiveFrom) {
    throw payrollError(400, 'invalid_dates', 'Effective end date must follow the start date');
  }
  await getCurrencyMetadata(prisma, context.user.organizationId, input.currencyCode);
  const components = await structureComponents(context, input.currencyCode, input.components);
  let created;
  try {
    created = await withSqliteRetry(() =>
      prisma.salaryStructure.create({
        data: {
          organizationId: context.user.organizationId,
          code: input.code,
          nameEn: input.nameEn,
          nameAr: input.nameAr,
          currencyCode: input.currencyCode,
          effectiveFrom: input.effectiveFrom,
          effectiveTo: input.effectiveTo ?? null,
          status: input.status ?? 'DRAFT',
          notes: input.notes ?? null,
          createdBy: context.user.id,
          components: { create: components },
        },
        include: { components: { include: { component: true } } },
      }),
    );
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw payrollError(
        409,
        'duplicate_structure',
        'A salary structure with this code already exists',
      );
    }
    throw error;
  }
  await recordPayrollAudit(prisma, {
    context,
    branchId: null,
    action: PAYROLL_AUDIT_ACTIONS.structureCreated,
    entityType: 'salary_structure',
    entityId: created.id,
    details: { code: created.code, currencyCode: created.currencyCode },
  });
  return created;
}

export async function updateSalaryStructure(context: AuthContext, input: StructureUpdateInput) {
  if (!hasPermission(context, PAYROLL_PERMISSIONS.structureManage)) {
    throw payrollError(403, 'forbidden', 'You cannot manage salary structures');
  }
  const existing = await withSqliteRetry(() =>
    prisma.salaryStructure.findFirst({
      where: { id: input.id, organizationId: context.user.organizationId },
    }),
  );
  if (!existing) throw payrollError(404, 'structure_not_found', 'Salary structure was not found');
  const currencyCode = input.currencyCode ?? existing.currencyCode;
  await getCurrencyMetadata(prisma, context.user.organizationId, currencyCode);
  const components =
    input.components === undefined
      ? undefined
      : await structureComponents(context, currencyCode, input.components);
  const updated = await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      if (components) {
        await tx.salaryStructureComponent.deleteMany({
          where: { organizationId: context.user.organizationId, structureId: existing.id },
        });
      }
      return tx.salaryStructure.update({
        where: { id: existing.id },
        data: {
          ...(input.code === undefined ? {} : { code: input.code }),
          ...(input.nameEn === undefined ? {} : { nameEn: input.nameEn }),
          ...(input.nameAr === undefined ? {} : { nameAr: input.nameAr }),
          ...(input.currencyCode === undefined ? {} : { currencyCode: input.currencyCode }),
          ...(input.effectiveFrom === undefined ? {} : { effectiveFrom: input.effectiveFrom }),
          ...(input.effectiveTo === undefined ? {} : { effectiveTo: input.effectiveTo }),
          ...(input.status === undefined ? {} : { status: input.status }),
          ...(input.notes === undefined ? {} : { notes: input.notes }),
          updatedBy: context.user.id,
          ...(components ? { components: { create: components } } : {}),
        },
        include: { components: { include: { component: true } } },
      });
    }),
  );
  await recordPayrollAudit(prisma, {
    context,
    branchId: null,
    action: PAYROLL_AUDIT_ACTIONS.structureUpdated,
    entityType: 'salary_structure',
    entityId: updated.id,
    details: { code: updated.code, status: updated.status },
  });
  return updated;
}

export async function getPayrollDashboard(context: AuthContext, branchId?: string) {
  if (
    !hasPermission(context, PAYROLL_PERMISSIONS.dashboardView) &&
    !hasPermission(context, PAYROLL_PERMISSIONS.review)
  ) {
    throw payrollError(403, 'forbidden', 'You cannot view the payroll dashboard');
  }
  const branchIds = branchId ? [branchId] : await accessibleBranchIds(context);
  if (branchId) await requireBranch(context, branchId);
  const [periods, salaries, adjustments, batches] = await Promise.all([
    withSqliteRetry(() =>
      prisma.payrollPeriod.findMany({
        where: { organizationId: context.user.organizationId, branchId: { in: branchIds } },
        orderBy: [{ startDate: 'desc' }],
        take: 12,
      }),
    ),
    withSqliteRetry(() =>
      prisma.employeeSalary.count({
        where: {
          organizationId: context.user.organizationId,
          branchId: { in: branchIds },
          status: 'ACTIVE',
        },
      }),
    ),
    withSqliteRetry(() =>
      prisma.payrollAdjustment.count({
        where: {
          organizationId: context.user.organizationId,
          branchId: { in: branchIds },
          status: { in: ['DRAFT', 'SUBMITTED', 'APPROVED'] },
        },
      }),
    ),
    withSqliteRetry(() =>
      prisma.payrollPaymentBatch.count({
        where: {
          organizationId: context.user.organizationId,
          branchId: { in: branchIds },
          status: 'INITIATED',
        },
      }),
    ),
  ]);
  const latest = periods[0] ?? null;
  return {
    periods,
    latest,
    activeSalaryCount: salaries,
    pendingAdjustmentCount: adjustments,
    initiatedPaymentBatchCount: batches,
    statusCounts: periods.reduce<Record<string, number>>((counts, period) => {
      counts[period.status] = (counts[period.status] ?? 0) + 1;
      return counts;
    }, {}),
  };
}

export async function getPayrollPageOptions(context: AuthContext) {
  const branchIds = await accessibleBranchIds(context);
  const organizationId = context.user.organizationId;
  await withSqliteRetry(() =>
    ensurePayrollCatalogDefaults(prisma, organizationId, context.user.id),
  );
  const [branches, currencies, employees, components, structures, periods, paymentMethods] =
    await Promise.all([
      prisma.branch.findMany({
        where: { organizationId, id: { in: branchIds } },
        orderBy: { code: 'asc' },
      }),
      prisma.organizationCurrency.findMany({
        where: { organizationId, isEnabled: true },
        include: { currency: true },
        orderBy: { currencyCode: 'asc' },
      }),
      prisma.hrEmployee.findMany({
        where: { organizationId, branchId: { in: branchIds }, isActive: true },
        include: { department: true, jobTitle: true, branch: true },
        orderBy: [{ branchId: 'asc' }, { employeeNumber: 'asc' }],
        take: 5000,
      }),
      prisma.payrollComponent.findMany({
        where: { organizationId },
        orderBy: [{ sortOrder: 'asc' }, { code: 'asc' }],
      }),
      prisma.salaryStructure.findMany({
        where: { organizationId },
        include: { components: { include: { component: true } } },
        orderBy: { code: 'asc' },
      }),
      prisma.payrollPeriod.findMany({
        where: { organizationId, branchId: { in: branchIds } },
        orderBy: [{ startDate: 'desc' }],
        take: 200,
      }),
      prisma.paymentMethod.findMany({
        where: { organizationId, isActive: true },
        orderBy: { code: 'asc' },
      }),
    ]);
  return {
    branches,
    currencies: currencies.map((currency) => ({
      code: currency.currencyCode,
      nameEn: currency.currency.nameEn,
      nameAr: currency.currency.nameAr,
      precision: currency.precisionOverride ?? currency.currency.minorUnits,
    })),
    employees,
    components,
    structures,
    periods,
    paymentMethods,
  };
}
