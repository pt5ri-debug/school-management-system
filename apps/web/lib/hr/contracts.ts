import 'server-only';
import type { z } from 'zod';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import {
  HR_AUDIT_ACTIONS,
  HR_CONTRACT_TRANSITIONS,
  HR_PERMISSIONS,
  type HrContractStatus,
} from './constants';
import type {
  contractDocumentSchema,
  contractRenewalSchema,
  contractSchema,
  contractStatusSchema,
  contractUpdateSchema,
} from './schemas';
import {
  accessibleBranchIds,
  assertDepartmentBranch,
  assertPermission,
  dateOnly,
  getEmployee,
  hrError,
  nextHrNumber,
  recordHrAudit,
  requireBranch,
} from './shared';

type ContractInput = z.infer<typeof contractSchema>;
type ContractUpdateInput = z.infer<typeof contractUpdateSchema>;
type ContractStatusInput = z.infer<typeof contractStatusSchema>;
type ContractRenewalInput = z.infer<typeof contractRenewalSchema>;
type ContractDocumentInput = z.infer<typeof contractDocumentSchema>;

const contractInclude = {
  employee: {
    select: { id: true, employeeNumber: true, nameEn: true, nameAr: true, branchId: true },
  },
  branch: true,
  contractType: true,
  jobTitle: true,
  department: true,
  documents: {
    include: {
      attachment: { select: { id: true, originalName: true, mimeType: true, sizeBytes: true } },
    },
  },
} as const;

export async function listContracts(
  context: AuthContext,
  query: { branchId?: string; status?: string; employeeId?: string; expiringDays?: number } = {},
) {
  assertPermission(context, HR_PERMISSIONS.employeeView);
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  const now = dateOnly(new Date());
  return withSqliteRetry(() =>
    prisma.hrContract.findMany({
      where: {
        organizationId: context.user.organizationId,
        branchId: { in: branchIds },
        ...(query.status ? { status: query.status } : {}),
        ...(query.employeeId ? { employeeId: query.employeeId } : {}),
        ...(query.expiringDays
          ? {
              status: { in: ['ACTIVE', 'APPROVED'] },
              endDate: {
                not: null,
                lte: new Date(now.getTime() + query.expiringDays * 86_400_000),
              },
            }
          : {}),
      },
      include: contractInclude,
      orderBy: [{ startDate: 'desc' }, { contractNumber: 'desc' }],
      take: 500,
    }),
  );
}

export async function getContractDetail(context: AuthContext, contractId: string) {
  assertPermission(context, HR_PERMISSIONS.employeeView);
  const contract = await withSqliteRetry(() =>
    prisma.hrContract.findFirst({
      where: { id: contractId, organizationId: context.user.organizationId },
      include: {
        ...contractInclude,
        previousContract: true,
        renewals: { orderBy: { startDate: 'asc' } },
      },
    }),
  );
  if (!contract) throw hrError(404, 'contract_not_found', 'Contract was not found');
  await requireBranch(context, contract.branchId);
  return contract;
}

async function assertContractReferences(
  context: AuthContext,
  branchId: string,
  input: {
    contractTypeId?: string;
    jobTitleId?: string | null;
    departmentId?: string | null;
  },
) {
  if (input.contractTypeId) {
    const type = await withSqliteRetry(() =>
      prisma.hrContractType.findFirst({
        where: { id: input.contractTypeId, organizationId: context.user.organizationId },
      }),
    );
    if (!type) throw hrError(400, 'invalid_reference', 'Contract type was not found');
  }
  if (input.jobTitleId) {
    const jobTitle = await withSqliteRetry(() =>
      prisma.hrJobTitle.findFirst({
        where: { id: input.jobTitleId ?? undefined, organizationId: context.user.organizationId },
      }),
    );
    if (!jobTitle) throw hrError(400, 'invalid_reference', 'Job title was not found');
  }
  await assertDepartmentBranch(context, input.departmentId, branchId);
}

export async function createContract(context: AuthContext, input: ContractInput) {
  assertPermission(context, HR_PERMISSIONS.contractManage);
  const employee = await getEmployee(context, input.employeeId);
  await requireBranch(context, employee.branchId);
  await assertContractReferences(context, employee.branchId, input);
  const organizationId = context.user.organizationId;
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const contractNumber =
        input.contractNumber?.trim() ||
        (await nextHrNumber(tx, {
          organizationId,
          key: 'contract',
          prefix: 'CON',
          padding: 5,
          scope: employee.branchId,
        }));
      const duplicate = await tx.hrContract.findFirst({
        where: { organizationId, contractNumber },
        select: { id: true },
      });
      if (duplicate) throw hrError(409, 'contract_number_exists', 'Contract number already exists');
      const created = await tx.hrContract.create({
        data: {
          organizationId,
          branchId: employee.branchId,
          employeeId: employee.id,
          contractNumber,
          contractTypeId: input.contractTypeId,
          jobTitleId: input.jobTitleId ?? employee.jobTitleId,
          departmentId: input.departmentId ?? employee.departmentId,
          startDate: dateOnly(input.startDate),
          endDate: input.endDate ? dateOnly(input.endDate) : null,
          workingHoursPerWeek: input.workingHoursPerWeek ?? null,
          status: input.status ?? 'DRAFT',
          notes: input.notes ?? null,
          createdBy: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: created.branchId,
        action: HR_AUDIT_ACTIONS.contractCreated,
        entityType: 'hr_contract',
        entityId: created.id,
        details: {
          contractNumber: created.contractNumber,
          employeeId: employee.id,
          status: created.status,
        },
      });
      return created;
    }),
  );
}

export async function updateContract(context: AuthContext, input: ContractUpdateInput) {
  assertPermission(context, HR_PERMISSIONS.contractManage);
  const contract = await getContractDetail(context, input.id);
  if (!['DRAFT', 'UNDER_REVIEW'].includes(contract.status)) {
    throw hrError(
      409,
      'contract_not_editable',
      'Only draft or under-review contracts can be edited. Use status workflows for other changes',
    );
  }
  if (input.contractTypeId) {
    await assertContractReferences(context, contract.branchId, {
      contractTypeId: input.contractTypeId,
      jobTitleId: input.jobTitleId,
      departmentId: input.departmentId,
    });
  }
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const updated = await tx.hrContract.update({
        where: { id: contract.id },
        data: {
          ...(input.contractNumber === undefined
            ? {}
            : { contractNumber: input.contractNumber ?? contract.contractNumber }),
          ...(input.contractTypeId === undefined ? {} : { contractTypeId: input.contractTypeId }),
          ...(input.jobTitleId === undefined ? {} : { jobTitleId: input.jobTitleId }),
          ...(input.departmentId === undefined ? {} : { departmentId: input.departmentId }),
          ...(input.startDate === undefined ? {} : { startDate: dateOnly(input.startDate) }),
          ...(input.endDate === undefined
            ? {}
            : { endDate: input.endDate ? dateOnly(input.endDate) : null }),
          ...(input.workingHoursPerWeek === undefined
            ? {}
            : { workingHoursPerWeek: input.workingHoursPerWeek }),
          ...(input.status === undefined ? {} : { status: input.status }),
          ...(input.notes === undefined ? {} : { notes: input.notes }),
          updatedBy: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: updated.branchId,
        action: HR_AUDIT_ACTIONS.contractUpdated,
        entityType: 'hr_contract',
        entityId: updated.id,
        details: { contractNumber: updated.contractNumber },
      });
      return updated;
    }),
  );
}

export async function changeContractStatus(context: AuthContext, input: ContractStatusInput) {
  assertPermission(context, HR_PERMISSIONS.contractManage);
  const contract = await getContractDetail(context, input.contractId);
  const from = contract.status as HrContractStatus;
  const allowed = HR_CONTRACT_TRANSITIONS[from] ?? [];
  if (!allowed.includes(input.status)) {
    throw hrError(
      409,
      'invalid_contract_transition',
      `Contract cannot move from ${from} to ${input.status}`,
    );
  }
  if (input.status === 'ACTIVE') {
    const active = await withSqliteRetry(() =>
      prisma.hrContract.findFirst({
        where: {
          organizationId: context.user.organizationId,
          employeeId: contract.employeeId,
          status: 'ACTIVE',
          id: { not: contract.id },
        },
        select: { id: true },
      }),
    );
    if (active) {
      throw hrError(409, 'active_contract_exists', 'The employee already has an active contract');
    }
  }
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const updated = await tx.hrContract.update({
        where: { id: contract.id },
        data: {
          status: input.status,
          ...(input.status === 'APPROVED'
            ? { approvedBy: context.user.id, approvedAt: new Date() }
            : {}),
          ...(input.status === 'TERMINATED'
            ? { terminatedAt: new Date(), terminationReason: input.reason }
            : {}),
          updatedBy: context.user.id,
        },
      });
      if (input.status === 'ACTIVE') {
        await tx.hrEmployee.update({
          where: { id: contract.employeeId },
          data: {
            contractStartDate: contract.startDate,
            contractEndDate: contract.endDate,
            updatedBy: context.user.id,
          },
        });
      }
      await recordHrAudit(tx, {
        context,
        branchId: contract.branchId,
        action: HR_AUDIT_ACTIONS.contractStatusChanged,
        entityType: 'hr_contract',
        entityId: contract.id,
        details: { from, to: input.status, reason: input.reason },
      });
      return updated;
    }),
  );
}

export async function renewContract(context: AuthContext, input: ContractRenewalInput) {
  assertPermission(context, HR_PERMISSIONS.contractManage);
  const previous = await getContractDetail(context, input.contractId);
  if (!['ACTIVE', 'EXPIRED'].includes(previous.status)) {
    throw hrError(409, 'contract_not_renewable', 'Only active or expired contracts can be renewed');
  }
  if (input.endDate && input.endDate < input.startDate) {
    throw hrError(400, 'invalid_dates', 'Renewal end date must be after the start date');
  }
  await assertContractReferences(context, previous.branchId, {
    contractTypeId: input.contractTypeId ?? previous.contractTypeId,
    jobTitleId: input.jobTitleId ?? previous.jobTitleId,
    departmentId: input.departmentId ?? previous.departmentId,
  });
  const organizationId = context.user.organizationId;
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const contractNumber = await nextHrNumber(tx, {
        organizationId,
        key: 'contract',
        prefix: 'CON',
        padding: 5,
        scope: previous.branchId,
      });
      const renewal = await tx.hrContract.create({
        data: {
          organizationId,
          branchId: previous.branchId,
          employeeId: previous.employeeId,
          contractNumber,
          contractTypeId: input.contractTypeId ?? previous.contractTypeId,
          jobTitleId: input.jobTitleId ?? previous.jobTitleId,
          departmentId: input.departmentId ?? previous.departmentId,
          startDate: dateOnly(input.startDate),
          endDate: input.endDate ? dateOnly(input.endDate) : null,
          workingHoursPerWeek: input.workingHoursPerWeek ?? previous.workingHoursPerWeek ?? null,
          status: 'ACTIVE',
          previousContractId: previous.id,
          notes: input.notes ?? null,
          approvedBy: context.user.id,
          approvedAt: new Date(),
          createdBy: context.user.id,
        },
      });
      await tx.hrContract.update({
        where: { id: previous.id },
        data: { status: 'RENEWED', updatedBy: context.user.id },
      });
      await tx.hrEmployee.update({
        where: { id: previous.employeeId },
        data: {
          contractStartDate: renewal.startDate,
          contractEndDate: renewal.endDate,
          updatedBy: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: previous.branchId,
        action: HR_AUDIT_ACTIONS.contractRenewed,
        entityType: 'hr_contract',
        entityId: renewal.id,
        details: { previousContractId: previous.id, contractNumber },
      });
      return renewal;
    }),
  );
}

export async function addContractDocument(context: AuthContext, input: ContractDocumentInput) {
  assertPermission(context, HR_PERMISSIONS.contractManage);
  const contract = await getContractDetail(context, input.contractId);
  const attachment = await withSqliteRetry(() =>
    prisma.attachment.findFirst({
      where: {
        id: input.attachmentId,
        organizationId: context.user.organizationId,
        branchId: contract.branchId,
      },
    }),
  );
  if (!attachment) throw hrError(400, 'invalid_attachment', 'Attachment was not found');
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const created = await tx.hrContractDocument.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: contract.branchId,
          contractId: contract.id,
          attachmentId: attachment.id,
          documentType: input.documentType,
          uploadedBy: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: contract.branchId,
        action: HR_AUDIT_ACTIONS.contractUpdated,
        entityType: 'hr_contract_document',
        entityId: created.id,
        details: { contractId: contract.id, documentType: input.documentType },
      });
      return created;
    }),
  );
}

export async function listExpiringContracts(context: AuthContext, days = 30) {
  assertPermission(context, HR_PERMISSIONS.employeeView);
  return listContracts(context, { expiringDays: days });
}
