import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import {
  CONFIDENTIALITY_LEVELS,
  DEFAULT_DOCUMENT_CATEGORIES,
  DOCUMENT_AUDIT_ACTIONS,
  DOCUMENT_PERMISSIONS,
  type ConfidentialityLevel,
} from './constants';
import {
  assertPermission,
  documentError,
  recordDocumentAudit,
  optionalString,
  parseJsonArray,
  requiredString,
  stringArray,
} from './shared';

export interface DocumentCategoryView {
  id: string;
  code: string;
  nameEn: string;
  nameAr: string;
  descriptionEn: string | null;
  descriptionAr: string | null;
  defaultConfidentiality: string;
  isSensitive: boolean;
  requiresApproval: boolean;
  allowedMimeTypes: string[];
  customFields: string[];
  accessRoleCodes: string[];
  isActive: boolean;
  sortOrder: number;
}

function view(row: {
  id: string;
  code: string;
  nameEn: string;
  nameAr: string;
  descriptionEn: string | null;
  descriptionAr: string | null;
  defaultConfidentiality: string;
  isSensitive: boolean;
  requiresApproval: boolean;
  allowedMimeTypesJson: string;
  customFieldsJson: string;
  accessRoleCodesJson: string;
  isActive: boolean;
  sortOrder: number;
}): DocumentCategoryView {
  return {
    id: row.id,
    code: row.code,
    nameEn: row.nameEn,
    nameAr: row.nameAr,
    descriptionEn: row.descriptionEn,
    descriptionAr: row.descriptionAr,
    defaultConfidentiality: row.defaultConfidentiality,
    isSensitive: row.isSensitive,
    requiresApproval: row.requiresApproval,
    allowedMimeTypes: parseJsonArray(row.allowedMimeTypesJson),
    customFields: parseJsonArray(row.customFieldsJson),
    accessRoleCodes: parseJsonArray(row.accessRoleCodesJson),
    isActive: row.isActive,
    sortOrder: row.sortOrder,
  };
}

export async function ensureDefaultCategories(context: AuthContext): Promise<void> {
  const organizationId = context.user.organizationId;
  const count = await withSqliteRetry(() =>
    prisma.documentCategory.count({ where: { organizationId } }),
  );
  if (count > 0) return;
  await withSqliteRetry(() =>
    prisma.$transaction(
      DEFAULT_DOCUMENT_CATEGORIES.map((category) =>
        prisma.documentCategory.create({
          data: {
            organizationId,
            code: category.code,
            nameEn: category.nameEn,
            nameAr: category.nameAr,
            defaultConfidentiality: category.defaultConfidentiality,
            isSensitive: category.isSensitive,
            requiresApproval: category.requiresApproval,
            sortOrder: category.sortOrder,
            createdBy: context.user.id,
          },
        }),
      ),
    ),
  );
}

export async function listDocumentCategories(
  context: AuthContext,
  includeInactive = false,
): Promise<DocumentCategoryView[]> {
  assertPermission(context, DOCUMENT_PERMISSIONS.categoryView);
  await ensureDefaultCategories(context);
  const rows = await withSqliteRetry(() =>
    prisma.documentCategory.findMany({
      where: {
        organizationId: context.user.organizationId,
        ...(includeInactive ? {} : { isActive: true }),
      },
      orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }],
    }),
  );
  return rows.map(view);
}

export async function getCategory(context: AuthContext, categoryId: string) {
  assertPermission(context, DOCUMENT_PERMISSIONS.categoryView);
  const row = await withSqliteRetry(() =>
    prisma.documentCategory.findFirst({
      where: { id: categoryId, organizationId: context.user.organizationId },
    }),
  );
  if (!row) throw documentError(404, 'category_not_found', 'Document category was not found');
  return view(row);
}

export async function createDocumentCategory(
  context: AuthContext,
  input: unknown,
): Promise<DocumentCategoryView> {
  assertPermission(context, DOCUMENT_PERMISSIONS.categoryManage);
  const body = input as Record<string, unknown>;
  const code = requiredString(body.code, 'Category code', 40).toUpperCase();
  if (!/^[A-Z0-9_]+$/.test(code)) {
    throw documentError(
      400,
      'invalid_code',
      'Category code must use uppercase letters, digits, and underscores',
    );
  }
  const confidentiality = String(body.defaultConfidentiality ?? 'INTERNAL').toUpperCase();
  if (!CONFIDENTIALITY_LEVELS.includes(confidentiality as ConfidentialityLevel)) {
    throw documentError(400, 'invalid_confidentiality', 'Confidentiality level is invalid');
  }
  const existing = await withSqliteRetry(() =>
    prisma.documentCategory.findFirst({
      where: { organizationId: context.user.organizationId, code },
      select: { id: true },
    }),
  );
  if (existing)
    throw documentError(409, 'category_exists', 'A category with this code already exists');
  const row = await withSqliteRetry(() =>
    prisma.documentCategory.create({
      data: {
        organizationId: context.user.organizationId,
        code,
        nameEn: requiredString(body.nameEn, 'English name', 120),
        nameAr: requiredString(body.nameAr, 'Arabic name', 120),
        descriptionEn: optionalString(body.descriptionEn),
        descriptionAr: optionalString(body.descriptionAr),
        defaultConfidentiality: confidentiality,
        isSensitive: Boolean(body.isSensitive),
        requiresApproval: Boolean(body.requiresApproval),
        allowedMimeTypesJson: JSON.stringify(
          stringArray(body.allowedMimeTypes, 'Allowed MIME types'),
        ),
        customFieldsJson: JSON.stringify(stringArray(body.customFields, 'Custom fields')),
        accessRoleCodesJson: JSON.stringify(stringArray(body.accessRoleCodes, 'Access roles')),
        sortOrder: Number.isFinite(Number(body.sortOrder)) ? Number(body.sortOrder) : 0,
        createdBy: context.user.id,
      },
    }),
  );
  await recordDocumentAudit(prisma, context, {
    action: DOCUMENT_AUDIT_ACTIONS.configurationChanged,
    details: { categoryId: row.id, change: 'created', code: row.code },
  });
  return view(row);
}

export async function updateDocumentCategory(
  context: AuthContext,
  categoryId: string,
  input: unknown,
): Promise<DocumentCategoryView> {
  assertPermission(context, DOCUMENT_PERMISSIONS.categoryManage);
  const body = input as Record<string, unknown>;
  const existing = await withSqliteRetry(() =>
    prisma.documentCategory.findFirst({
      where: { id: categoryId, organizationId: context.user.organizationId },
    }),
  );
  if (!existing) throw documentError(404, 'category_not_found', 'Document category was not found');
  const confidentiality = String(
    body.defaultConfidentiality ?? existing.defaultConfidentiality,
  ).toUpperCase();
  if (!CONFIDENTIALITY_LEVELS.includes(confidentiality as ConfidentialityLevel)) {
    throw documentError(400, 'invalid_confidentiality', 'Confidentiality level is invalid');
  }
  const row = await withSqliteRetry(() =>
    prisma.documentCategory.update({
      where: { id: existing.id },
      data: {
        nameEn:
          body.nameEn === undefined
            ? existing.nameEn
            : requiredString(body.nameEn, 'English name', 120),
        nameAr:
          body.nameAr === undefined
            ? existing.nameAr
            : requiredString(body.nameAr, 'Arabic name', 120),
        descriptionEn:
          body.descriptionEn === undefined
            ? existing.descriptionEn
            : optionalString(body.descriptionEn),
        descriptionAr:
          body.descriptionAr === undefined
            ? existing.descriptionAr
            : optionalString(body.descriptionAr),
        defaultConfidentiality: confidentiality,
        isSensitive:
          body.isSensitive === undefined ? existing.isSensitive : Boolean(body.isSensitive),
        requiresApproval:
          body.requiresApproval === undefined
            ? existing.requiresApproval
            : Boolean(body.requiresApproval),
        allowedMimeTypesJson:
          body.allowedMimeTypes === undefined
            ? existing.allowedMimeTypesJson
            : JSON.stringify(stringArray(body.allowedMimeTypes, 'Allowed MIME types')),
        customFieldsJson:
          body.customFields === undefined
            ? existing.customFieldsJson
            : JSON.stringify(stringArray(body.customFields, 'Custom fields')),
        accessRoleCodesJson:
          body.accessRoleCodes === undefined
            ? existing.accessRoleCodesJson
            : JSON.stringify(stringArray(body.accessRoleCodes, 'Access roles')),
        sortOrder:
          body.sortOrder === undefined
            ? existing.sortOrder
            : Number.isFinite(Number(body.sortOrder))
              ? Number(body.sortOrder)
              : existing.sortOrder,
        isActive: body.isActive === undefined ? existing.isActive : Boolean(body.isActive),
        updatedBy: context.user.id,
      },
    }),
  );
  await recordDocumentAudit(prisma, context, {
    action: DOCUMENT_AUDIT_ACTIONS.configurationChanged,
    details: { categoryId: row.id, change: 'updated', code: row.code },
  });
  return view(row);
}
