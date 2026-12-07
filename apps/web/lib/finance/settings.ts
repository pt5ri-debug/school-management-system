import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import { SECURITY_AUDIT_ACTIONS } from '../security/constants';
import type { AuthContext } from '../security/session';
import type { AcademicYearFinanceConfigInput, FinanceSettingsUpdateInput } from './schemas';
import {
  accessibleBranchIds,
  ensureFinanceCatalogDefaults,
  ensureFinanceConfiguration,
  financeError,
  getCurrencyMetadata,
  recordFinanceEvent,
  requireBranch,
} from './shared';

export interface FinanceSettingsView {
  configuration: {
    id: string;
    branchId: string;
    defaultCurrencyCode: string;
    allowAdvancePayments: boolean;
    allowCrossCurrencyAllocation: boolean;
    requireDiscountApproval: boolean;
    requireRefundApproval: boolean;
    requireReversalApproval: boolean;
    invoicePrefix: string;
    receiptPrefix: string;
    creditNotePrefix: string;
    refundPrefix: string;
    documentPadding: number;
  };
  branches: Array<{ id: string; code: string; nameEn: string; nameAr: string }>;
  currencies: Array<{
    code: string;
    nameEn: string;
    nameAr: string;
    minorUnits: number;
    precision: number;
  }>;
  academicYearConfigurations: Array<{
    id: string;
    academicYearId: string;
    academicYearName: string;
    defaultCurrencyCode: string;
    invoiceDueDays: number;
    allowInstallments: boolean;
    notes: string | null;
  }>;
}

function requireView(context: AuthContext): void {
  if (
    !hasPermission(context, 'finance.settings.manage') &&
    !hasPermission(context, 'finance.dashboard.view')
  ) {
    throw financeError(403, 'forbidden', 'You cannot view finance settings');
  }
}

async function resolveBranchId(context: AuthContext, branchId?: string): Promise<string> {
  if (branchId) {
    await requireBranch(context, branchId);
    return branchId;
  }
  if (context.user.defaultBranchId && context.branchIds.has(context.user.defaultBranchId)) {
    return context.user.defaultBranchId;
  }
  const branches = await accessibleBranchIds(context);
  const first = branches[0];
  if (!first) throw financeError(403, 'no_branch_access', 'No branch is available');
  return first;
}

export async function getFinanceSettings(
  context: AuthContext,
  branchId?: string,
): Promise<FinanceSettingsView> {
  requireView(context);
  const resolvedBranchId = await resolveBranchId(context, branchId);
  const configuration = await ensureFinanceConfiguration(context, resolvedBranchId);
  await withSqliteRetry(() =>
    ensureFinanceCatalogDefaults(prisma, context.user.organizationId, context.user.id),
  );
  const accessibleIds = await accessibleBranchIds(context);
  const [branches, currencies, academicYearConfigurations] = await Promise.all([
    withSqliteRetry(() =>
      prisma.branch.findMany({
        where: {
          organizationId: context.user.organizationId,
          id: { in: accessibleIds },
        },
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
      prisma.academicYearFinanceConfiguration.findMany({
        where: {
          organizationId: context.user.organizationId,
          branchId: resolvedBranchId,
        },
        include: { academicYear: true },
        orderBy: { createdAt: 'asc' },
      }),
    ),
  ]);

  return {
    configuration: {
      id: configuration.id,
      branchId: configuration.branchId,
      defaultCurrencyCode: configuration.defaultCurrencyCode,
      allowAdvancePayments: configuration.allowAdvancePayments,
      allowCrossCurrencyAllocation: configuration.allowCrossCurrencyAllocation,
      requireDiscountApproval: configuration.requireDiscountApproval,
      requireRefundApproval: configuration.requireRefundApproval,
      requireReversalApproval: configuration.requireReversalApproval,
      invoicePrefix: configuration.invoicePrefix,
      receiptPrefix: configuration.receiptPrefix,
      creditNotePrefix: configuration.creditNotePrefix,
      refundPrefix: configuration.refundPrefix,
      documentPadding: configuration.documentPadding,
    },
    branches: branches.map((branch) => ({
      id: branch.id,
      code: branch.code,
      nameEn: branch.nameEn,
      nameAr: branch.nameAr,
    })),
    currencies: currencies.map((entry) => ({
      code: entry.currency.code,
      nameEn: entry.currency.nameEn,
      nameAr: entry.currency.nameAr,
      minorUnits: entry.currency.minorUnits,
      precision: entry.precisionOverride ?? entry.currency.minorUnits,
    })),
    academicYearConfigurations: academicYearConfigurations.map((entry) => ({
      id: entry.id,
      academicYearId: entry.academicYearId,
      academicYearName: entry.academicYear.name,
      defaultCurrencyCode: entry.defaultCurrencyCode,
      invoiceDueDays: entry.invoiceDueDays,
      allowInstallments: entry.allowInstallments,
      notes: entry.notes,
    })),
  };
}

export async function updateFinanceSettings(
  context: AuthContext,
  input: FinanceSettingsUpdateInput,
): Promise<FinanceSettingsView> {
  if (!hasPermission(context, 'finance.settings.manage')) {
    throw financeError(403, 'forbidden', 'You cannot manage finance settings');
  }
  await requireBranch(context, input.branchId);
  await getCurrencyMetadata(prisma, context.user.organizationId, input.defaultCurrencyCode);
  const current = await ensureFinanceConfiguration(context, input.branchId);

  await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      await tx.financeConfiguration.update({
        where: { id: current.id },
        data: {
          defaultCurrencyCode: input.defaultCurrencyCode,
          allowAdvancePayments: input.allowAdvancePayments,
          allowCrossCurrencyAllocation: input.allowCrossCurrencyAllocation ?? false,
          requireDiscountApproval: input.requireDiscountApproval,
          requireRefundApproval: input.requireRefundApproval,
          requireReversalApproval: input.requireReversalApproval,
          invoicePrefix: input.invoicePrefix,
          receiptPrefix: input.receiptPrefix,
          creditNotePrefix: input.creditNotePrefix,
          refundPrefix: input.refundPrefix,
          documentPadding: input.documentPadding,
          updatedBy: context.user.id,
        },
      });
      const sequences = [
        { documentType: 'INVOICE', prefix: input.invoicePrefix },
        { documentType: 'RECEIPT', prefix: input.receiptPrefix },
        { documentType: 'CREDIT_NOTE', prefix: input.creditNotePrefix },
        { documentType: 'REFUND', prefix: input.refundPrefix },
      ];
      for (const sequence of sequences) {
        await tx.financeNumberSequence.upsert({
          where: {
            organizationId_branchId_documentType: {
              organizationId: context.user.organizationId,
              branchId: input.branchId,
              documentType: sequence.documentType,
            },
          },
          create: {
            organizationId: context.user.organizationId,
            branchId: input.branchId,
            documentType: sequence.documentType,
            prefix: sequence.prefix,
            padding: input.documentPadding,
          },
          update: {
            prefix: sequence.prefix,
            padding: input.documentPadding,
          },
        });
      }
      await recordFinanceEvent(tx, {
        organizationId: context.user.organizationId,
        branchId: input.branchId,
        entityType: 'FinanceConfiguration',
        entityId: current.id,
        action: SECURITY_AUDIT_ACTIONS.financeSettingsUpdated,
        actorId: context.user.id,
      });
    }),
  );
  return getFinanceSettings(context, input.branchId);
}

export async function upsertAcademicYearFinanceConfig(
  context: AuthContext,
  input: AcademicYearFinanceConfigInput,
): Promise<FinanceSettingsView> {
  if (!hasPermission(context, 'finance.settings.manage')) {
    throw financeError(403, 'forbidden', 'You cannot manage finance settings');
  }
  await requireBranch(context, input.branchId);
  await getCurrencyMetadata(prisma, context.user.organizationId, input.defaultCurrencyCode);
  const year = await withSqliteRetry(() =>
    prisma.academicYear.findFirst({
      where: { id: input.academicYearId, organizationId: context.user.organizationId },
    }),
  );
  if (!year) throw financeError(404, 'academic_year_not_found', 'Academic year was not found');

  await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      await tx.academicYearFinanceConfiguration.upsert({
        where: {
          organizationId_branchId_academicYearId: {
            organizationId: context.user.organizationId,
            branchId: input.branchId,
            academicYearId: input.academicYearId,
          },
        },
        create: {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          academicYearId: input.academicYearId,
          defaultCurrencyCode: input.defaultCurrencyCode,
          invoiceDueDays: input.invoiceDueDays,
          allowInstallments: input.allowInstallments,
          notes: input.notes ?? null,
          updatedBy: context.user.id,
        },
        update: {
          defaultCurrencyCode: input.defaultCurrencyCode,
          invoiceDueDays: input.invoiceDueDays,
          allowInstallments: input.allowInstallments,
          notes: input.notes ?? null,
          updatedBy: context.user.id,
        },
      });
      await recordFinanceEvent(tx, {
        organizationId: context.user.organizationId,
        branchId: input.branchId,
        entityType: 'AcademicYearFinanceConfiguration',
        entityId: input.academicYearId,
        action: SECURITY_AUDIT_ACTIONS.financeSettingsUpdated,
        actorId: context.user.id,
      });
    }),
  );
  return getFinanceSettings(context, input.branchId);
}
