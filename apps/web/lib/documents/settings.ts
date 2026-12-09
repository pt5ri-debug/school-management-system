import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { assertBranchAccess } from '../security/authorization';
import type { AuthContext } from '../security/session';
import { getEnvironment } from '../env';
import { DEFAULT_MIME_TYPES, DOCUMENT_AUDIT_ACTIONS, DOCUMENT_PERMISSIONS } from './constants';
import { assertPermission, documentError, parseJsonArray, recordDocumentAudit } from './shared';

export interface DocumentSettingsView {
  id: string;
  branchId: string | null;
  referencePrefix: string;
  maxUploadBytes: number;
  allowedMimeTypes: string[];
  requireApproval: boolean;
  separationOfDuties: boolean;
  retentionReviewDays: number | null;
  isActive: boolean;
}

function view(row: {
  id: string;
  branchId: string | null;
  referencePrefix: string;
  maxUploadBytes: number | null;
  allowedMimeTypesJson: string;
  requireApproval: boolean;
  separationOfDuties: boolean;
  retentionReviewDays: number | null;
  isActive: boolean;
}): DocumentSettingsView {
  return {
    id: row.id,
    branchId: row.branchId,
    referencePrefix: row.referencePrefix,
    maxUploadBytes: row.maxUploadBytes ?? getEnvironment().MAX_UPLOAD_BYTES,
    allowedMimeTypes: parseJsonArray(row.allowedMimeTypesJson),
    requireApproval: row.requireApproval,
    separationOfDuties: row.separationOfDuties,
    retentionReviewDays: row.retentionReviewDays,
    isActive: row.isActive,
  };
}

export async function getDocumentSettings(
  context: AuthContext,
  branchId?: string | null,
): Promise<DocumentSettingsView> {
  const organizationId = context.user.organizationId;
  if (branchId) await assertBranchAccess(context, branchId);
  const existing = await withSqliteRetry(() =>
    prisma.documentSetting.findFirst({
      where: { organizationId, branchId: branchId ?? null, isActive: true },
    }),
  );
  if (existing) return view(existing);

  if (branchId) {
    const organizationDefault = await getDocumentSettings(context, null);
    return { ...organizationDefault, branchId };
  }

  const created = await withSqliteRetry(() =>
    prisma.documentSetting.create({
      data: {
        organizationId,
        branchId: null,
        referencePrefix: 'DOC',
        maxUploadBytes: getEnvironment().MAX_UPLOAD_BYTES,
        allowedMimeTypesJson: JSON.stringify(DEFAULT_MIME_TYPES),
        requireApproval: false,
        separationOfDuties: true,
        retentionReviewDays: 90,
        updatedBy: context.user.id,
      },
    }),
  );
  return view(created);
}

export async function saveDocumentSettings(
  context: AuthContext,
  input: {
    branchId?: string | null;
    referencePrefix: string;
    maxUploadBytes?: number | null;
    allowedMimeTypes: string[];
    requireApproval: boolean;
    separationOfDuties: boolean;
    retentionReviewDays?: number | null;
  },
): Promise<DocumentSettingsView> {
  assertPermission(context, DOCUMENT_PERMISSIONS.settingsManage);
  const organizationId = context.user.organizationId;
  const branchId = input.branchId ?? null;
  if (branchId) {
    const branch = await withSqliteRetry(() =>
      prisma.branch.findFirst({ where: { id: branchId, organizationId }, select: { id: true } }),
    );
    if (!branch) throw documentError(404, 'branch_not_found', 'Branch was not found');
    if (!context.allBranches && !context.branchIds.has(branchId)) {
      throw documentError(403, 'forbidden', 'You do not have access to this branch');
    }
  }
  const prefix = input.referencePrefix.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 12) || 'DOC';
  const mimeTypes =
    input.allowedMimeTypes.length > 0 ? input.allowedMimeTypes : [...DEFAULT_MIME_TYPES];
  const data = {
    referencePrefix: prefix,
    maxUploadBytes: input.maxUploadBytes ?? getEnvironment().MAX_UPLOAD_BYTES,
    allowedMimeTypesJson: JSON.stringify(mimeTypes),
    requireApproval: input.requireApproval,
    separationOfDuties: input.separationOfDuties,
    retentionReviewDays: input.retentionReviewDays ?? null,
    updatedBy: context.user.id,
    isActive: true,
  };
  const existing = await withSqliteRetry(() =>
    prisma.documentSetting.findFirst({ where: { organizationId, branchId } }),
  );
  const saved = existing
    ? await withSqliteRetry(() =>
        prisma.documentSetting.update({ where: { id: existing.id }, data }),
      )
    : await withSqliteRetry(() =>
        prisma.documentSetting.create({ data: { organizationId, branchId, ...data } }),
      );
  await recordDocumentAudit(prisma, context, {
    branchId,
    action: DOCUMENT_AUDIT_ACTIONS.configurationChanged,
    details: { setting: 'document_settings', branchId },
  });
  return view(saved);
}

export async function resolveUploadPolicy(
  context: AuthContext,
  branchId: string | null,
  categoryAllowedMimeTypes: string[],
): Promise<{
  maxUploadBytes: number;
  allowedMimeTypes: string[];
  requireApproval: boolean;
  separationOfDuties: boolean;
}> {
  const settings = await getDocumentSettings(context, branchId);
  const allowedMimeTypes =
    categoryAllowedMimeTypes.length > 0
      ? categoryAllowedMimeTypes.filter((type) => settings.allowedMimeTypes.includes(type))
      : settings.allowedMimeTypes;
  return {
    maxUploadBytes: Math.min(settings.maxUploadBytes, getEnvironment().MAX_UPLOAD_BYTES),
    allowedMimeTypes,
    requireApproval: settings.requireApproval,
    separationOfDuties: settings.separationOfDuties,
  };
}

export async function listDocumentBranches(context: AuthContext) {
  const branches = await withSqliteRetry(() =>
    prisma.branch.findMany({
      where: {
        organizationId: context.user.organizationId,
        isActive: true,
        ...(context.allBranches ? {} : { id: { in: [...context.branchIds] } }),
      },
      select: { id: true, code: true, nameEn: true, nameAr: true },
      orderBy: { code: 'asc' },
    }),
  );
  return branches;
}
