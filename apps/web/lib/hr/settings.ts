import 'server-only';
import type { z } from 'zod';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import { HR_AUDIT_ACTIONS, HR_PERMISSIONS } from './constants';
import type {
  contractTypeSchema,
  contractTypeUpdateSchema,
  departmentSchema,
  departmentUpdateSchema,
  documentCategorySchema,
  documentCategoryUpdateSchema,
  employmentStatusSchema,
  employmentStatusUpdateSchema,
  employmentTypeSchema,
  employmentTypeUpdateSchema,
  hrSettingsSchema,
  jobGradeSchema,
  jobGradeUpdateSchema,
  jobTitleSchema,
  jobTitleUpdateSchema,
  leavePolicySchema,
  leavePolicyUpdateSchema,
  leaveTypeSchema,
  leaveTypeUpdateSchema,
  requestTypeSchema,
  requestTypeUpdateSchema,
  workScheduleSchema,
  workScheduleUpdateSchema,
} from './schemas';
import {
  accessibleBranchIds,
  assertPermission,
  hrError,
  recordHrAudit,
  requireBranch,
} from './shared';

type SettingsInput = z.infer<typeof hrSettingsSchema>;
type DepartmentInput = z.infer<typeof departmentSchema>;
type DepartmentUpdateInput = z.infer<typeof departmentUpdateSchema>;
type JobGradeInput = z.infer<typeof jobGradeSchema>;
type JobGradeUpdateInput = z.infer<typeof jobGradeUpdateSchema>;
type JobTitleInput = z.infer<typeof jobTitleSchema>;
type JobTitleUpdateInput = z.infer<typeof jobTitleUpdateSchema>;
type EmploymentTypeInput = z.infer<typeof employmentTypeSchema>;
type EmploymentTypeUpdateInput = z.infer<typeof employmentTypeUpdateSchema>;
type ContractTypeInput = z.infer<typeof contractTypeSchema>;
type ContractTypeUpdateInput = z.infer<typeof contractTypeUpdateSchema>;
type EmploymentStatusInput = z.infer<typeof employmentStatusSchema>;
type EmploymentStatusUpdateInput = z.infer<typeof employmentStatusUpdateSchema>;
type WorkScheduleInput = z.infer<typeof workScheduleSchema>;
type WorkScheduleUpdateInput = z.infer<typeof workScheduleUpdateSchema>;
type LeaveTypeInput = z.infer<typeof leaveTypeSchema>;
type LeaveTypeUpdateInput = z.infer<typeof leaveTypeUpdateSchema>;
type LeavePolicyInput = z.infer<typeof leavePolicySchema>;
type LeavePolicyUpdateInput = z.infer<typeof leavePolicyUpdateSchema>;
type DocumentCategoryInput = z.infer<typeof documentCategorySchema>;
type DocumentCategoryUpdateInput = z.infer<typeof documentCategoryUpdateSchema>;
type RequestTypeInput = z.infer<typeof requestTypeSchema>;
type RequestTypeUpdateInput = z.infer<typeof requestTypeUpdateSchema>;

function assertManage(context: AuthContext) {
  assertPermission(context, HR_PERMISSIONS.settingsManage);
}

export async function listHrSettings(context: AuthContext, branchId?: string) {
  const branchIds = branchId ? [branchId] : await accessibleBranchIds(context);
  if (branchId) await requireBranch(context, branchId);
  return withSqliteRetry(() =>
    prisma.hrSetting.findMany({
      where: { organizationId: context.user.organizationId, branchId: { in: branchIds } },
      include: { branch: true, defaultWorkSchedule: true },
      orderBy: { branchId: 'asc' },
    }),
  );
}

export async function getHrSettings(context: AuthContext, branchId: string) {
  await requireBranch(context, branchId);
  return withSqliteRetry(() =>
    prisma.hrSetting.findFirst({
      where: { organizationId: context.user.organizationId, branchId },
      include: { branch: true, defaultWorkSchedule: true },
    }),
  );
}

export async function saveHrSettings(context: AuthContext, input: SettingsInput) {
  assertManage(context);
  await requireBranch(context, input.branchId);
  if (input.defaultWorkScheduleId) {
    const schedule = await withSqliteRetry(() =>
      prisma.hrWorkSchedule.findFirst({
        where: {
          id: input.defaultWorkScheduleId ?? undefined,
          organizationId: context.user.organizationId,
          branchId: input.branchId,
        },
      }),
    );
    if (!schedule) throw hrError(400, 'invalid_schedule', 'Default work schedule was not found');
  }
  const data = {
    organizationId: context.user.organizationId,
    branchId: input.branchId,
    isEnabled: input.isEnabled,
    employeeNumberPrefix: input.employeeNumberPrefix,
    employeeNumberPadding: input.employeeNumberPadding,
    contractExpiryAlertDays: input.contractExpiryAlertDays,
    probationDefaultDays: input.probationDefaultDays,
    defaultWorkScheduleId: input.defaultWorkScheduleId ?? null,
    allowEmployeeSelfService: input.allowEmployeeSelfService,
    requireLeaveApproval: input.requireLeaveApproval,
    allowPartialDayLeave: input.allowPartialDayLeave,
    attendanceRequiresApproval: input.attendanceRequiresApproval,
    notes: input.notes ?? null,
    updatedBy: context.user.id,
  };
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const saved = await tx.hrSetting.upsert({
        where: {
          organizationId_branchId: {
            organizationId: context.user.organizationId,
            branchId: input.branchId,
          },
        },
        create: { ...data, createdBy: context.user.id },
        update: data,
      });
      await recordHrAudit(tx, {
        context,
        branchId: saved.branchId,
        action: HR_AUDIT_ACTIONS.settingsConfigured,
        entityType: 'hr_setting',
        entityId: saved.id,
        details: { isEnabled: saved.isEnabled, employeeNumberPrefix: saved.employeeNumberPrefix },
      });
      return saved;
    }),
  );
}

async function branchScope(context: AuthContext, branchId?: string) {
  if (branchId) {
    await requireBranch(context, branchId);
    return [branchId];
  }
  return accessibleBranchIds(context);
}

export async function listDepartments(context: AuthContext, branchId?: string) {
  const branchIds = await branchScope(context, branchId);
  return withSqliteRetry(() =>
    prisma.hrDepartment.findMany({
      where: { organizationId: context.user.organizationId, branchId: { in: branchIds } },
      include: { branch: true, parent: true, _count: { select: { employees: true } } },
      orderBy: [{ branchId: 'asc' }, { sortOrder: 'asc' }, { code: 'asc' }],
    }),
  );
}

export async function createDepartment(context: AuthContext, input: DepartmentInput) {
  assertManage(context);
  await requireBranch(context, input.branchId);
  if (input.parentId) {
    const parent = await withSqliteRetry(() =>
      prisma.hrDepartment.findFirst({
        where: {
          id: input.parentId ?? undefined,
          organizationId: context.user.organizationId,
          branchId: input.branchId,
        },
      }),
    );
    if (!parent) throw hrError(400, 'invalid_parent', 'Parent department was not found');
  }
  if (input.managerEmployeeId) {
    const manager = await withSqliteRetry(() =>
      prisma.hrEmployee.findFirst({
        where: {
          id: input.managerEmployeeId ?? undefined,
          organizationId: context.user.organizationId,
          branchId: input.branchId,
        },
      }),
    );
    if (!manager) throw hrError(400, 'invalid_manager', 'Manager employee was not found');
  }
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const created = await tx.hrDepartment.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          code: input.code,
          nameEn: input.nameEn,
          nameAr: input.nameAr,
          unitType: input.unitType ?? 'DEPARTMENT',
          parentId: input.parentId ?? null,
          managerEmployeeId: input.managerEmployeeId ?? null,
          sortOrder: input.sortOrder ?? 0,
          isActive: input.isActive ?? true,
          createdBy: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: created.branchId,
        action: HR_AUDIT_ACTIONS.configCreated,
        entityType: 'hr_department',
        entityId: created.id,
        details: { code: created.code },
      });
      return created;
    }),
  );
}

export async function updateDepartment(context: AuthContext, input: DepartmentUpdateInput) {
  assertManage(context);
  const existing = await withSqliteRetry(() =>
    prisma.hrDepartment.findFirst({
      where: { id: input.id, organizationId: context.user.organizationId },
    }),
  );
  if (!existing) throw hrError(404, 'department_not_found', 'Department was not found');
  await requireBranch(context, existing.branchId);
  if (input.parentId === existing.id) {
    throw hrError(400, 'invalid_parent', 'A department cannot be its own parent');
  }
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const updated = await tx.hrDepartment.update({
        where: { id: existing.id },
        data: {
          ...(input.code === undefined ? {} : { code: input.code }),
          ...(input.nameEn === undefined ? {} : { nameEn: input.nameEn }),
          ...(input.nameAr === undefined ? {} : { nameAr: input.nameAr }),
          ...(input.unitType === undefined ? {} : { unitType: input.unitType }),
          ...(input.parentId === undefined ? {} : { parentId: input.parentId }),
          ...(input.managerEmployeeId === undefined
            ? {}
            : { managerEmployeeId: input.managerEmployeeId }),
          ...(input.sortOrder === undefined ? {} : { sortOrder: input.sortOrder }),
          ...(input.isActive === undefined ? {} : { isActive: input.isActive }),
          updatedBy: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: updated.branchId,
        action: HR_AUDIT_ACTIONS.configUpdated,
        entityType: 'hr_department',
        entityId: updated.id,
        details: { code: updated.code },
      });
      return updated;
    }),
  );
}

export async function listJobGrades(context: AuthContext) {
  return withSqliteRetry(() =>
    prisma.hrJobGrade.findMany({
      where: { organizationId: context.user.organizationId },
      orderBy: [{ level: 'asc' }, { code: 'asc' }],
    }),
  );
}

export async function createJobGrade(context: AuthContext, input: JobGradeInput) {
  assertManage(context);
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const created = await tx.hrJobGrade.create({
        data: {
          organizationId: context.user.organizationId,
          code: input.code,
          nameEn: input.nameEn,
          nameAr: input.nameAr,
          level: input.level,
          description: input.description ?? null,
          isActive: input.isActive ?? true,
          createdBy: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: null,
        action: HR_AUDIT_ACTIONS.configCreated,
        entityType: 'hr_job_grade',
        entityId: created.id,
        details: { code: created.code },
      });
      return created;
    }),
  );
}

export async function updateJobGrade(context: AuthContext, input: JobGradeUpdateInput) {
  assertManage(context);
  const existing = await withSqliteRetry(() =>
    prisma.hrJobGrade.findFirst({
      where: { id: input.id, organizationId: context.user.organizationId },
    }),
  );
  if (!existing) throw hrError(404, 'job_grade_not_found', 'Job grade was not found');
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const updated = await tx.hrJobGrade.update({
        where: { id: existing.id },
        data: {
          ...(input.code === undefined ? {} : { code: input.code }),
          ...(input.nameEn === undefined ? {} : { nameEn: input.nameEn }),
          ...(input.nameAr === undefined ? {} : { nameAr: input.nameAr }),
          ...(input.level === undefined ? {} : { level: input.level }),
          ...(input.description === undefined ? {} : { description: input.description }),
          ...(input.isActive === undefined ? {} : { isActive: input.isActive }),
          updatedBy: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: null,
        action: HR_AUDIT_ACTIONS.configUpdated,
        entityType: 'hr_job_grade',
        entityId: updated.id,
        details: { code: updated.code },
      });
      return updated;
    }),
  );
}

export async function listJobTitles(context: AuthContext) {
  return withSqliteRetry(() =>
    prisma.hrJobTitle.findMany({
      where: { organizationId: context.user.organizationId },
      include: { jobGrade: true, _count: { select: { employees: true } } },
      orderBy: { code: 'asc' },
    }),
  );
}

export async function createJobTitle(context: AuthContext, input: JobTitleInput) {
  assertManage(context);
  if (input.jobGradeId) {
    const grade = await withSqliteRetry(() =>
      prisma.hrJobGrade.findFirst({
        where: { id: input.jobGradeId ?? undefined, organizationId: context.user.organizationId },
      }),
    );
    if (!grade) throw hrError(400, 'invalid_job_grade', 'Job grade was not found');
  }
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const created = await tx.hrJobTitle.create({
        data: {
          organizationId: context.user.organizationId,
          code: input.code,
          nameEn: input.nameEn,
          nameAr: input.nameAr,
          jobGradeId: input.jobGradeId ?? null,
          description: input.description ?? null,
          isActive: input.isActive ?? true,
          createdBy: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: null,
        action: HR_AUDIT_ACTIONS.configCreated,
        entityType: 'hr_job_title',
        entityId: created.id,
        details: { code: created.code },
      });
      return created;
    }),
  );
}

export async function updateJobTitle(context: AuthContext, input: JobTitleUpdateInput) {
  assertManage(context);
  const existing = await withSqliteRetry(() =>
    prisma.hrJobTitle.findFirst({
      where: { id: input.id, organizationId: context.user.organizationId },
    }),
  );
  if (!existing) throw hrError(404, 'job_title_not_found', 'Job title was not found');
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const updated = await tx.hrJobTitle.update({
        where: { id: existing.id },
        data: {
          ...(input.code === undefined ? {} : { code: input.code }),
          ...(input.nameEn === undefined ? {} : { nameEn: input.nameEn }),
          ...(input.nameAr === undefined ? {} : { nameAr: input.nameAr }),
          ...(input.jobGradeId === undefined ? {} : { jobGradeId: input.jobGradeId }),
          ...(input.description === undefined ? {} : { description: input.description }),
          ...(input.isActive === undefined ? {} : { isActive: input.isActive }),
          updatedBy: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: null,
        action: HR_AUDIT_ACTIONS.configUpdated,
        entityType: 'hr_job_title',
        entityId: updated.id,
        details: { code: updated.code },
      });
      return updated;
    }),
  );
}

export async function listEmploymentTypes(context: AuthContext) {
  return withSqliteRetry(() =>
    prisma.hrEmploymentType.findMany({
      where: { organizationId: context.user.organizationId },
      orderBy: [{ sortOrder: 'asc' }, { code: 'asc' }],
    }),
  );
}

export async function createEmploymentType(context: AuthContext, input: EmploymentTypeInput) {
  assertManage(context);
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const created = await tx.hrEmploymentType.create({
        data: {
          organizationId: context.user.organizationId,
          code: input.code,
          nameEn: input.nameEn,
          nameAr: input.nameAr,
          isTeaching: input.isTeaching ?? false,
          sortOrder: input.sortOrder ?? 0,
          isActive: input.isActive ?? true,
          createdBy: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: null,
        action: HR_AUDIT_ACTIONS.configCreated,
        entityType: 'hr_employment_type',
        entityId: created.id,
        details: { code: created.code },
      });
      return created;
    }),
  );
}

export async function updateEmploymentType(context: AuthContext, input: EmploymentTypeUpdateInput) {
  assertManage(context);
  const existing = await withSqliteRetry(() =>
    prisma.hrEmploymentType.findFirst({
      where: { id: input.id, organizationId: context.user.organizationId },
    }),
  );
  if (!existing) throw hrError(404, 'employment_type_not_found', 'Employment type was not found');
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const updated = await tx.hrEmploymentType.update({
        where: { id: existing.id },
        data: {
          ...(input.code === undefined ? {} : { code: input.code }),
          ...(input.nameEn === undefined ? {} : { nameEn: input.nameEn }),
          ...(input.nameAr === undefined ? {} : { nameAr: input.nameAr }),
          ...(input.isTeaching === undefined ? {} : { isTeaching: input.isTeaching }),
          ...(input.sortOrder === undefined ? {} : { sortOrder: input.sortOrder }),
          ...(input.isActive === undefined ? {} : { isActive: input.isActive }),
          updatedBy: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: null,
        action: HR_AUDIT_ACTIONS.configUpdated,
        entityType: 'hr_employment_type',
        entityId: updated.id,
        details: { code: updated.code },
      });
      return updated;
    }),
  );
}

export async function listContractTypes(context: AuthContext) {
  return withSqliteRetry(() =>
    prisma.hrContractType.findMany({
      where: { organizationId: context.user.organizationId },
      orderBy: [{ sortOrder: 'asc' }, { code: 'asc' }],
    }),
  );
}

export async function createContractType(context: AuthContext, input: ContractTypeInput) {
  assertManage(context);
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const created = await tx.hrContractType.create({
        data: {
          organizationId: context.user.organizationId,
          code: input.code,
          nameEn: input.nameEn,
          nameAr: input.nameAr,
          sortOrder: input.sortOrder ?? 0,
          isActive: input.isActive ?? true,
          createdBy: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: null,
        action: HR_AUDIT_ACTIONS.configCreated,
        entityType: 'hr_contract_type',
        entityId: created.id,
        details: { code: created.code },
      });
      return created;
    }),
  );
}

export async function updateContractType(context: AuthContext, input: ContractTypeUpdateInput) {
  assertManage(context);
  const existing = await withSqliteRetry(() =>
    prisma.hrContractType.findFirst({
      where: { id: input.id, organizationId: context.user.organizationId },
    }),
  );
  if (!existing) throw hrError(404, 'contract_type_not_found', 'Contract type was not found');
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const updated = await tx.hrContractType.update({
        where: { id: existing.id },
        data: {
          ...(input.code === undefined ? {} : { code: input.code }),
          ...(input.nameEn === undefined ? {} : { nameEn: input.nameEn }),
          ...(input.nameAr === undefined ? {} : { nameAr: input.nameAr }),
          ...(input.sortOrder === undefined ? {} : { sortOrder: input.sortOrder }),
          ...(input.isActive === undefined ? {} : { isActive: input.isActive }),
          updatedBy: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: null,
        action: HR_AUDIT_ACTIONS.configUpdated,
        entityType: 'hr_contract_type',
        entityId: updated.id,
        details: { code: updated.code },
      });
      return updated;
    }),
  );
}

export async function listEmploymentStatuses(context: AuthContext) {
  return withSqliteRetry(() =>
    prisma.hrEmploymentStatus.findMany({
      where: { organizationId: context.user.organizationId },
      orderBy: [{ sortOrder: 'asc' }, { code: 'asc' }],
    }),
  );
}

export async function createEmploymentStatus(context: AuthContext, input: EmploymentStatusInput) {
  assertManage(context);
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const created = await tx.hrEmploymentStatus.create({
        data: {
          organizationId: context.user.organizationId,
          code: input.code,
          nameEn: input.nameEn,
          nameAr: input.nameAr,
          category: input.category,
          sortOrder: input.sortOrder ?? 0,
          isActive: input.isActive ?? true,
          createdBy: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: null,
        action: HR_AUDIT_ACTIONS.configCreated,
        entityType: 'hr_employment_status',
        entityId: created.id,
        details: { code: created.code, category: created.category },
      });
      return created;
    }),
  );
}

export async function updateEmploymentStatus(
  context: AuthContext,
  input: EmploymentStatusUpdateInput,
) {
  assertManage(context);
  const existing = await withSqliteRetry(() =>
    prisma.hrEmploymentStatus.findFirst({
      where: { id: input.id, organizationId: context.user.organizationId },
    }),
  );
  if (!existing)
    throw hrError(404, 'employment_status_not_found', 'Employment status was not found');
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const updated = await tx.hrEmploymentStatus.update({
        where: { id: existing.id },
        data: {
          ...(input.code === undefined ? {} : { code: input.code }),
          ...(input.nameEn === undefined ? {} : { nameEn: input.nameEn }),
          ...(input.nameAr === undefined ? {} : { nameAr: input.nameAr }),
          ...(input.category === undefined ? {} : { category: input.category }),
          ...(input.sortOrder === undefined ? {} : { sortOrder: input.sortOrder }),
          ...(input.isActive === undefined ? {} : { isActive: input.isActive }),
          updatedBy: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: null,
        action: HR_AUDIT_ACTIONS.configUpdated,
        entityType: 'hr_employment_status',
        entityId: updated.id,
        details: { code: updated.code, category: updated.category },
      });
      return updated;
    }),
  );
}

export async function listWorkSchedules(context: AuthContext, branchId?: string) {
  const branchIds = await branchScope(context, branchId);
  return withSqliteRetry(() =>
    prisma.hrWorkSchedule.findMany({
      where: { organizationId: context.user.organizationId, branchId: { in: branchIds } },
      include: { branch: true },
      orderBy: [{ branchId: 'asc' }, { code: 'asc' }],
    }),
  );
}

export async function createWorkSchedule(context: AuthContext, input: WorkScheduleInput) {
  assertManage(context);
  await requireBranch(context, input.branchId);
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      if (input.isDefault) {
        await tx.hrWorkSchedule.updateMany({
          where: {
            organizationId: context.user.organizationId,
            branchId: input.branchId,
            isDefault: true,
          },
          data: { isDefault: false },
        });
      }
      const created = await tx.hrWorkSchedule.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          code: input.code,
          nameEn: input.nameEn,
          nameAr: input.nameAr,
          workingDays: input.workingDays,
          startTime: input.startTime,
          endTime: input.endTime,
          breakMinutes: input.breakMinutes ?? 0,
          graceMinutes: input.graceMinutes ?? 0,
          requiredMinutesPerDay: input.requiredMinutesPerDay ?? null,
          isDefault: input.isDefault ?? false,
          isActive: input.isActive ?? true,
          createdBy: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: created.branchId,
        action: HR_AUDIT_ACTIONS.configCreated,
        entityType: 'hr_work_schedule',
        entityId: created.id,
        details: { code: created.code },
      });
      return created;
    }),
  );
}

export async function updateWorkSchedule(context: AuthContext, input: WorkScheduleUpdateInput) {
  assertManage(context);
  const existing = await withSqliteRetry(() =>
    prisma.hrWorkSchedule.findFirst({
      where: { id: input.id, organizationId: context.user.organizationId },
    }),
  );
  if (!existing) throw hrError(404, 'work_schedule_not_found', 'Work schedule was not found');
  await requireBranch(context, existing.branchId);
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      if (input.isDefault) {
        await tx.hrWorkSchedule.updateMany({
          where: {
            organizationId: context.user.organizationId,
            branchId: existing.branchId,
            isDefault: true,
            id: { not: existing.id },
          },
          data: { isDefault: false },
        });
      }
      const updated = await tx.hrWorkSchedule.update({
        where: { id: existing.id },
        data: {
          ...(input.code === undefined ? {} : { code: input.code }),
          ...(input.nameEn === undefined ? {} : { nameEn: input.nameEn }),
          ...(input.nameAr === undefined ? {} : { nameAr: input.nameAr }),
          ...(input.workingDays === undefined ? {} : { workingDays: input.workingDays }),
          ...(input.startTime === undefined ? {} : { startTime: input.startTime }),
          ...(input.endTime === undefined ? {} : { endTime: input.endTime }),
          ...(input.breakMinutes === undefined ? {} : { breakMinutes: input.breakMinutes }),
          ...(input.graceMinutes === undefined ? {} : { graceMinutes: input.graceMinutes }),
          ...(input.requiredMinutesPerDay === undefined
            ? {}
            : { requiredMinutesPerDay: input.requiredMinutesPerDay }),
          ...(input.isDefault === undefined ? {} : { isDefault: input.isDefault }),
          ...(input.isActive === undefined ? {} : { isActive: input.isActive }),
          updatedBy: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: updated.branchId,
        action: HR_AUDIT_ACTIONS.configUpdated,
        entityType: 'hr_work_schedule',
        entityId: updated.id,
        details: { code: updated.code },
      });
      return updated;
    }),
  );
}

export async function listLeaveTypes(context: AuthContext, branchId?: string) {
  const branchIds = await branchScope(context, branchId);
  return withSqliteRetry(() =>
    prisma.hrLeaveType.findMany({
      where: { organizationId: context.user.organizationId, branchId: { in: branchIds } },
      include: { branch: true, policies: true },
      orderBy: [{ branchId: 'asc' }, { sortOrder: 'asc' }, { code: 'asc' }],
    }),
  );
}

export async function createLeaveType(context: AuthContext, input: LeaveTypeInput) {
  assertManage(context);
  await requireBranch(context, input.branchId);
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const created = await tx.hrLeaveType.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          code: input.code,
          nameEn: input.nameEn,
          nameAr: input.nameAr,
          category: input.category,
          requiresDocument: input.requiresDocument ?? false,
          allowPartialDay: input.allowPartialDay ?? true,
          isPaid: input.isPaid ?? true,
          sortOrder: input.sortOrder ?? 0,
          isActive: input.isActive ?? true,
          createdBy: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: created.branchId,
        action: HR_AUDIT_ACTIONS.configCreated,
        entityType: 'hr_leave_type',
        entityId: created.id,
        details: { code: created.code },
      });
      return created;
    }),
  );
}

export async function updateLeaveType(context: AuthContext, input: LeaveTypeUpdateInput) {
  assertManage(context);
  const existing = await withSqliteRetry(() =>
    prisma.hrLeaveType.findFirst({
      where: { id: input.id, organizationId: context.user.organizationId },
    }),
  );
  if (!existing) throw hrError(404, 'leave_type_not_found', 'Leave type was not found');
  await requireBranch(context, existing.branchId);
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const updated = await tx.hrLeaveType.update({
        where: { id: existing.id },
        data: {
          ...(input.code === undefined ? {} : { code: input.code }),
          ...(input.nameEn === undefined ? {} : { nameEn: input.nameEn }),
          ...(input.nameAr === undefined ? {} : { nameAr: input.nameAr }),
          ...(input.category === undefined ? {} : { category: input.category }),
          ...(input.requiresDocument === undefined
            ? {}
            : { requiresDocument: input.requiresDocument }),
          ...(input.allowPartialDay === undefined
            ? {}
            : { allowPartialDay: input.allowPartialDay }),
          ...(input.isPaid === undefined ? {} : { isPaid: input.isPaid }),
          ...(input.sortOrder === undefined ? {} : { sortOrder: input.sortOrder }),
          ...(input.isActive === undefined ? {} : { isActive: input.isActive }),
          updatedBy: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: updated.branchId,
        action: HR_AUDIT_ACTIONS.configUpdated,
        entityType: 'hr_leave_type',
        entityId: updated.id,
        details: { code: updated.code },
      });
      return updated;
    }),
  );
}

export async function listLeavePolicies(context: AuthContext, branchId?: string) {
  const branchIds = await branchScope(context, branchId);
  return withSqliteRetry(() =>
    prisma.hrLeavePolicy.findMany({
      where: { organizationId: context.user.organizationId, branchId: { in: branchIds } },
      include: { leaveType: true, employmentType: true, branch: true },
      orderBy: [{ branchId: 'asc' }, { leaveTypeId: 'asc' }],
    }),
  );
}

export async function createLeavePolicy(context: AuthContext, input: LeavePolicyInput) {
  assertManage(context);
  await requireBranch(context, input.branchId);
  const leaveType = await withSqliteRetry(() =>
    prisma.hrLeaveType.findFirst({
      where: {
        id: input.leaveTypeId,
        organizationId: context.user.organizationId,
        branchId: input.branchId,
      },
    }),
  );
  if (!leaveType) throw hrError(400, 'invalid_leave_type', 'Leave type was not found');
  if (input.employmentTypeId) {
    const employmentType = await withSqliteRetry(() =>
      prisma.hrEmploymentType.findFirst({
        where: {
          id: input.employmentTypeId ?? undefined,
          organizationId: context.user.organizationId,
        },
      }),
    );
    if (!employmentType) {
      throw hrError(400, 'invalid_employment_type', 'Employment type was not found');
    }
  }
  const employmentTypeKey = input.employmentTypeId ?? 'ALL';
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const created = await tx.hrLeavePolicy.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          leaveTypeId: input.leaveTypeId,
          employmentTypeId: input.employmentTypeId ?? null,
          employmentTypeKey,
          entitlementDays: input.entitlementDays,
          accrualPeriod: input.accrualPeriod,
          maxCarryOverDays: input.maxCarryOverDays,
          minNoticeDays: input.minNoticeDays,
          maxConsecutiveDays: input.maxConsecutiveDays ?? null,
          requiresDocument: input.requiresDocument ?? leaveType.requiresDocument,
          effectiveFrom: input.effectiveFrom ?? null,
          effectiveTo: input.effectiveTo ?? null,
          isActive: input.isActive ?? true,
          createdBy: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: created.branchId,
        action: HR_AUDIT_ACTIONS.configCreated,
        entityType: 'hr_leave_policy',
        entityId: created.id,
        details: { leaveTypeId: created.leaveTypeId, entitlementDays: created.entitlementDays },
      });
      return created;
    }),
  );
}

export async function updateLeavePolicy(context: AuthContext, input: LeavePolicyUpdateInput) {
  assertManage(context);
  const existing = await withSqliteRetry(() =>
    prisma.hrLeavePolicy.findFirst({
      where: { id: input.id, organizationId: context.user.organizationId },
    }),
  );
  if (!existing) throw hrError(404, 'leave_policy_not_found', 'Leave policy was not found');
  await requireBranch(context, existing.branchId);
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const updated = await tx.hrLeavePolicy.update({
        where: { id: existing.id },
        data: {
          ...(input.employmentTypeId === undefined
            ? {}
            : {
                employmentTypeId: input.employmentTypeId,
                employmentTypeKey: input.employmentTypeId ?? 'ALL',
              }),
          ...(input.entitlementDays === undefined
            ? {}
            : { entitlementDays: input.entitlementDays }),
          ...(input.accrualPeriod === undefined ? {} : { accrualPeriod: input.accrualPeriod }),
          ...(input.maxCarryOverDays === undefined
            ? {}
            : { maxCarryOverDays: input.maxCarryOverDays }),
          ...(input.minNoticeDays === undefined ? {} : { minNoticeDays: input.minNoticeDays }),
          ...(input.maxConsecutiveDays === undefined
            ? {}
            : { maxConsecutiveDays: input.maxConsecutiveDays }),
          ...(input.requiresDocument === undefined
            ? {}
            : { requiresDocument: input.requiresDocument }),
          ...(input.effectiveFrom === undefined ? {} : { effectiveFrom: input.effectiveFrom }),
          ...(input.effectiveTo === undefined ? {} : { effectiveTo: input.effectiveTo }),
          ...(input.isActive === undefined ? {} : { isActive: input.isActive }),
          updatedBy: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: updated.branchId,
        action: HR_AUDIT_ACTIONS.configUpdated,
        entityType: 'hr_leave_policy',
        entityId: updated.id,
        details: { leaveTypeId: updated.leaveTypeId, entitlementDays: updated.entitlementDays },
      });
      return updated;
    }),
  );
}

export async function listDocumentCategories(context: AuthContext) {
  return withSqliteRetry(() =>
    prisma.hrDocumentCategory.findMany({
      where: { organizationId: context.user.organizationId },
      orderBy: [{ sortOrder: 'asc' }, { code: 'asc' }],
    }),
  );
}

export async function createDocumentCategory(context: AuthContext, input: DocumentCategoryInput) {
  assertManage(context);
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const created = await tx.hrDocumentCategory.create({
        data: {
          organizationId: context.user.organizationId,
          code: input.code,
          nameEn: input.nameEn,
          nameAr: input.nameAr,
          isConfidential: input.isConfidential ?? false,
          requiresExpiry: input.requiresExpiry ?? false,
          sortOrder: input.sortOrder ?? 0,
          isActive: input.isActive ?? true,
          createdBy: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: null,
        action: HR_AUDIT_ACTIONS.configCreated,
        entityType: 'hr_document_category',
        entityId: created.id,
        details: { code: created.code },
      });
      return created;
    }),
  );
}

export async function updateDocumentCategory(
  context: AuthContext,
  input: DocumentCategoryUpdateInput,
) {
  assertManage(context);
  const existing = await withSqliteRetry(() =>
    prisma.hrDocumentCategory.findFirst({
      where: { id: input.id, organizationId: context.user.organizationId },
    }),
  );
  if (!existing)
    throw hrError(404, 'document_category_not_found', 'Document category was not found');
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const updated = await tx.hrDocumentCategory.update({
        where: { id: existing.id },
        data: {
          ...(input.code === undefined ? {} : { code: input.code }),
          ...(input.nameEn === undefined ? {} : { nameEn: input.nameEn }),
          ...(input.nameAr === undefined ? {} : { nameAr: input.nameAr }),
          ...(input.isConfidential === undefined ? {} : { isConfidential: input.isConfidential }),
          ...(input.requiresExpiry === undefined ? {} : { requiresExpiry: input.requiresExpiry }),
          ...(input.sortOrder === undefined ? {} : { sortOrder: input.sortOrder }),
          ...(input.isActive === undefined ? {} : { isActive: input.isActive }),
          updatedBy: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: null,
        action: HR_AUDIT_ACTIONS.configUpdated,
        entityType: 'hr_document_category',
        entityId: updated.id,
        details: { code: updated.code },
      });
      return updated;
    }),
  );
}

export async function listRequestTypes(context: AuthContext) {
  return withSqliteRetry(() =>
    prisma.hrRequestType.findMany({
      where: { organizationId: context.user.organizationId },
      orderBy: [{ sortOrder: 'asc' }, { code: 'asc' }],
    }),
  );
}

export async function createRequestType(context: AuthContext, input: RequestTypeInput) {
  assertManage(context);
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const created = await tx.hrRequestType.create({
        data: {
          organizationId: context.user.organizationId,
          code: input.code,
          nameEn: input.nameEn,
          nameAr: input.nameAr,
          requiresApproval: input.requiresApproval ?? true,
          requiresSalaryData: input.requiresSalaryData ?? false,
          templateEn: input.templateEn ?? null,
          templateAr: input.templateAr ?? null,
          sortOrder: input.sortOrder ?? 0,
          isActive: input.isActive ?? true,
          createdBy: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: null,
        action: HR_AUDIT_ACTIONS.configCreated,
        entityType: 'hr_request_type',
        entityId: created.id,
        details: { code: created.code },
      });
      return created;
    }),
  );
}

export async function updateRequestType(context: AuthContext, input: RequestTypeUpdateInput) {
  assertManage(context);
  const existing = await withSqliteRetry(() =>
    prisma.hrRequestType.findFirst({
      where: { id: input.id, organizationId: context.user.organizationId },
    }),
  );
  if (!existing) throw hrError(404, 'request_type_not_found', 'Request type was not found');
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const updated = await tx.hrRequestType.update({
        where: { id: existing.id },
        data: {
          ...(input.code === undefined ? {} : { code: input.code }),
          ...(input.nameEn === undefined ? {} : { nameEn: input.nameEn }),
          ...(input.nameAr === undefined ? {} : { nameAr: input.nameAr }),
          ...(input.requiresApproval === undefined
            ? {}
            : { requiresApproval: input.requiresApproval }),
          ...(input.requiresSalaryData === undefined
            ? {}
            : { requiresSalaryData: input.requiresSalaryData }),
          ...(input.templateEn === undefined ? {} : { templateEn: input.templateEn }),
          ...(input.templateAr === undefined ? {} : { templateAr: input.templateAr }),
          ...(input.sortOrder === undefined ? {} : { sortOrder: input.sortOrder }),
          ...(input.isActive === undefined ? {} : { isActive: input.isActive }),
          updatedBy: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: null,
        action: HR_AUDIT_ACTIONS.configUpdated,
        entityType: 'hr_request_type',
        entityId: updated.id,
        details: { code: updated.code },
      });
      return updated;
    }),
  );
}

export async function bootstrapHrDefaults(context: AuthContext, branchId: string) {
  assertManage(context);
  await requireBranch(context, branchId);
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const organizationId = context.user.organizationId;
      const schedule = await tx.hrWorkSchedule.upsert({
        where: {
          organizationId_branchId_code: { organizationId, branchId, code: 'STANDARD' },
        },
        create: {
          organizationId,
          branchId,
          code: 'STANDARD',
          nameEn: 'Standard schedule',
          nameAr: 'الدوام القياسي',
          workingDays: '0,1,2,3,4',
          startTime: '08:00',
          endTime: '15:00',
          breakMinutes: 30,
          graceMinutes: 10,
          requiredMinutesPerDay: 390,
          isDefault: true,
          createdBy: context.user.id,
        },
        update: {},
      });
      const setting = await tx.hrSetting.upsert({
        where: { organizationId_branchId: { organizationId, branchId } },
        create: {
          organizationId,
          branchId,
          defaultWorkScheduleId: schedule.id,
          createdBy: context.user.id,
        },
        update: { defaultWorkScheduleId: schedule.id, updatedBy: context.user.id },
      });
      const types = [
        ['FULL_TIME', 'Full-time', 'دوام كامل', false, 1],
        ['PART_TIME', 'Part-time', 'دوام جزئي', false, 2],
        ['TEMPORARY', 'Temporary', 'مؤقت', false, 3],
        ['CONTRACT', 'Contract-based', 'بعقد', false, 4],
        ['SUBSTITUTE', 'Substitute', 'بديل', false, 5],
        ['INTERN', 'Intern', 'متدرب', false, 6],
        ['OTHER', 'Other', 'أخرى', false, 7],
      ] as const;
      for (const [code, nameEn, nameAr, isTeaching, sortOrder] of types) {
        await tx.hrEmploymentType.upsert({
          where: { organizationId_code: { organizationId, code } },
          create: {
            organizationId,
            code,
            nameEn,
            nameAr,
            isTeaching,
            sortOrder,
            createdBy: context.user.id,
          },
          update: {},
        });
      }
      const statuses = [
        ['ACTIVE', 'Active', 'على رأس العمل', 'ACTIVE', 1],
        ['PROBATION', 'Probation', 'فترة التجربة', 'PROBATION', 2],
        ['SUSPENDED', 'Suspended', 'موقوف', 'SUSPENDED', 3],
        ['RESIGNED', 'Resigned', 'مستقيل', 'SEPARATED', 4],
        ['TERMINATED', 'Terminated', 'منتهي الخدمة', 'SEPARATED', 5],
        ['RETIRED', 'Retired', 'متقاعد', 'SEPARATED', 6],
      ] as const;
      for (const [code, nameEn, nameAr, category, sortOrder] of statuses) {
        await tx.hrEmploymentStatus.upsert({
          where: { organizationId_code: { organizationId, code } },
          create: {
            organizationId,
            code,
            nameEn,
            nameAr,
            category,
            sortOrder,
            createdBy: context.user.id,
          },
          update: {},
        });
      }
      const contractTypes = [
        ['PERMANENT', 'Permanent', 'دائم', 1],
        ['FIXED_TERM', 'Fixed term', 'محدد المدة', 2],
        ['TEMPORARY', 'Temporary', 'مؤقت', 3],
        ['PART_TIME', 'Part-time', 'جزئي', 4],
      ] as const;
      for (const [code, nameEn, nameAr, sortOrder] of contractTypes) {
        await tx.hrContractType.upsert({
          where: { organizationId_code: { organizationId, code } },
          create: {
            organizationId,
            code,
            nameEn,
            nameAr,
            sortOrder,
            createdBy: context.user.id,
          },
          update: {},
        });
      }
      const categories = [
        ['CONTRACT', 'Employment contract', 'عقد العمل', false, true, 1],
        ['QUALIFICATION', 'Qualification', 'مؤهل علمي', false, false, 2],
        ['CERTIFICATE', 'Certificate', 'شهادة', false, true, 3],
        ['IDENTIFICATION', 'Identification', 'هوية', true, true, 4],
        ['LEAVE_SUPPORT', 'Leave supporting document', 'مستند إجازة', true, false, 5],
        ['TRAINING_CERTIFICATE', 'Training certificate', 'شهادة تدريب', false, true, 6],
        ['EMPLOYMENT_LETTER', 'Employment letter', 'خطاب توظيف', false, false, 7],
        ['OTHER', 'Other', 'أخرى', false, false, 8],
      ] as const;
      for (const [code, nameEn, nameAr, isConfidential, requiresExpiry, sortOrder] of categories) {
        await tx.hrDocumentCategory.upsert({
          where: { organizationId_code: { organizationId, code } },
          create: {
            organizationId,
            code,
            nameEn,
            nameAr,
            isConfidential,
            requiresExpiry,
            sortOrder,
            createdBy: context.user.id,
          },
          update: {},
        });
      }
      const leaveTypes = [
        ['ANNUAL', 'Annual leave', 'إجازة سنوية', 'ANNUAL', 1],
        ['SICK', 'Sick leave', 'إجازة مرضية', 'SICK', 2],
        ['EMERGENCY', 'Emergency leave', 'إجازة طارئة', 'EMERGENCY', 3],
        ['UNPAID', 'Unpaid leave', 'إجازة بدون راتب', 'UNPAID', 4],
        ['MATERNITY', 'Maternity leave', 'إجازة أمومة', 'MATERNITY', 5],
        ['PATERNITY', 'Paternity leave', 'إجازة أبوة', 'PATERNITY', 6],
        ['OFFICIAL', 'Official assignment', 'مهمة رسمية', 'OFFICIAL', 7],
        ['OTHER', 'Other leave', 'إجازة أخرى', 'OTHER', 8],
      ] as const;
      for (const [code, nameEn, nameAr, category, sortOrder] of leaveTypes) {
        await tx.hrLeaveType.upsert({
          where: {
            organizationId_branchId_code: { organizationId, branchId, code },
          },
          create: {
            organizationId,
            branchId,
            code,
            nameEn,
            nameAr,
            category,
            requiresDocument: category === 'SICK' || category === 'MATERNITY',
            sortOrder,
            createdBy: context.user.id,
          },
          update: {},
        });
      }
      const requestTypes = [
        ['EMPLOYMENT_CERTIFICATE', 'Employment certificate', 'شهادة عمل', false, 1],
        ['EXPERIENCE_CERTIFICATE', 'Experience certificate', 'شهادة خبرة', false, 2],
        ['LEAVE_STATEMENT', 'Leave statement', 'كشف إجازات', false, 3],
        ['DATA_CORRECTION', 'Employment data correction', 'تصحيح بيانات', false, 4],
        ['CONTRACT_COPY', 'Contract copy', 'نسخة عقد', false, 5],
        ['RESIGNATION', 'Resignation request', 'طلب استقالة', false, 6],
        ['SALARY_CERTIFICATE', 'Salary certificate', 'شهادة راتب', true, 7],
        ['OTHER', 'Other request', 'طلب آخر', false, 8],
      ] as const;
      for (const [code, nameEn, nameAr, requiresSalaryData, sortOrder] of requestTypes) {
        await tx.hrRequestType.upsert({
          where: { organizationId_code: { organizationId, code } },
          create: {
            organizationId,
            code,
            nameEn,
            nameAr,
            requiresSalaryData,
            sortOrder,
            createdBy: context.user.id,
          },
          update: {},
        });
      }
      await recordHrAudit(tx, {
        context,
        branchId,
        action: HR_AUDIT_ACTIONS.settingsConfigured,
        entityType: 'hr_setting',
        entityId: setting.id,
        details: { bootstrap: true },
      });
      return { setting, schedule };
    }),
  );
}

export async function getHrDashboard(context: AuthContext, branchId?: string) {
  const branchIds = branchId ? [branchId] : await accessibleBranchIds(context);
  if (branchId) await requireBranch(context, branchId);
  const where = { organizationId: context.user.organizationId, branchId: { in: branchIds } };
  const today = new Date();
  const alertDays = 30;
  const [
    employees,
    statuses,
    departments,
    jobTitles,
    expiringContracts,
    pendingLeaves,
    pendingCorrections,
    pendingRequests,
    openEvaluations,
    upcomingTraining,
  ] = await Promise.all([
    prisma.hrEmployee.count({ where: { ...where, isActive: true } }),
    prisma.hrEmployee.groupBy({
      by: ['employmentStatusId'],
      where: { ...where, isActive: true },
      _count: { _all: true },
    }),
    prisma.hrDepartment.count({ where: { ...where, isActive: true } }),
    prisma.hrJobTitle.count({
      where: { organizationId: context.user.organizationId, isActive: true },
    }),
    prisma.hrContract.count({
      where: {
        ...where,
        status: { in: ['ACTIVE', 'APPROVED'] },
        endDate: { not: null, lte: addDays(today, alertDays) },
      },
    }),
    prisma.hrLeaveRequest.count({
      where: { ...where, status: { in: ['SUBMITTED', 'UNDER_REVIEW'] } },
    }),
    prisma.hrAttendanceCorrection.count({ where: { ...where, status: 'SUBMITTED' } }),
    prisma.hrEmployeeRequest.count({
      where: { ...where, status: { in: ['SUBMITTED', 'UNDER_REVIEW', 'RETURNED_FOR_CORRECTION'] } },
    }),
    prisma.hrEvaluation.count({
      where: {
        ...where,
        status: { in: ['DRAFT', 'SELF_ASSESSMENT', 'SUBMITTED', 'UNDER_REVIEW'] },
      },
    }),
    prisma.hrTrainingCourse.count({
      where: { ...where, status: { in: ['PLANNED', 'IN_PROGRESS'] } },
    }),
  ]);
  const statusRows = await prisma.hrEmploymentStatus.findMany({
    where: {
      organizationId: context.user.organizationId,
      id: { in: statuses.map((status) => status.employmentStatusId) },
    },
    select: { id: true, code: true, category: true },
  });
  const statusById = new Map(statusRows.map((status) => [status.id, status]));
  const byStatus = statuses.map((status) => ({
    statusId: status.employmentStatusId,
    code: statusById.get(status.employmentStatusId)?.code ?? 'UNKNOWN',
    category: statusById.get(status.employmentStatusId)?.category ?? 'UNKNOWN',
    count: status._count._all,
  }));
  return {
    employees,
    departments,
    jobTitles,
    expiringContracts,
    pendingLeaves,
    pendingCorrections,
    pendingRequests,
    openEvaluations,
    upcomingTraining,
    byStatus,
  };
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86_400_000);
}
