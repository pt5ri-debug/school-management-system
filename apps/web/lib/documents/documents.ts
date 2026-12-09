import 'server-only';
import type { Prisma } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { assertBranchAccess } from '../security/authorization';
import type { AuthContext } from '../security/session';
import {
  copyUpload,
  deleteUpload,
  hashUpload,
  listUploadFiles,
  openUploadStream,
  saveUpload,
  StorageError,
  uploadExists,
} from '../storage';
import {
  ASSOCIATION_TARGETS,
  CONFIDENTIALITY_LEVELS,
  DOCUMENT_AUDIT_ACTIONS,
  DOCUMENT_PERMISSIONS,
  DOCUMENT_STATUS_TRANSITIONS,
  MIME_EXTENSIONS,
  PREVIEWABLE_MIME_TYPES,
  type ConfidentialityLevel,
  type DocumentStatus,
} from './constants';
import { canAccessAssociation, canAccessDocument, canAccessCategory } from './access';
import {
  assertPermission,
  accessibleBranchIds,
  dateOnly,
  dateRangeFilter,
  documentError,
  nextDocumentReference,
  normalizeTag,
  optionalString,
  pageParams,
  parseDate,
  parseJsonArray,
  parseJsonObject,
  recordDocumentAudit,
  requiredString,
  stringArray,
} from './shared';
import { createAssociations, normalizeAssociationInput } from './associations';
import { getDocumentSettings, resolveUploadPolicy } from './settings';

const DOCUMENT_INCLUDE = {
  category: true,
  tags: true,
  associations: true,
  versions: { orderBy: { versionNumber: 'asc' as const } },
} as const;

type DocumentRow = Prisma.DocumentGetPayload<{ include: typeof DOCUMENT_INCLUDE }>;

export interface DocumentVersionView {
  id: string;
  versionNumber: number;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  revisionDescription: string | null;
  uploadedBy: string;
  isCurrent: boolean;
  status: string;
  createdAt: string;
}

export interface DocumentView {
  id: string;
  reference: string;
  titleEn: string;
  titleAr: string;
  description: string | null;
  category: {
    id: string;
    code: string;
    nameEn: string;
    nameAr: string;
    isSensitive: boolean;
  };
  branchId: string | null;
  documentType: string | null;
  documentDate: string | null;
  registrationDate: string;
  effectiveDate: string | null;
  expiryDate: string | null;
  issuingAuthority: string | null;
  referenceNumber: string | null;
  language: string;
  confidentiality: string;
  status: string;
  ownerDepartment: string | null;
  ownerUserId: string | null;
  currentVersionNumber: number;
  isArchived: boolean;
  legalHold: boolean;
  disposedAt: string | null;
  customFields: Record<string, unknown>;
  notes: string | null;
  tags: string[];
  versions: DocumentVersionView[];
  currentVersion: DocumentVersionView | null;
  associations: Array<{
    id: string;
    entityType: string;
    entityId: string;
    label: string | null;
    typeLabelEn: string;
    typeLabelAr: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

function versionView(row: DocumentRow['versions'][number]): DocumentVersionView {
  return {
    id: row.id,
    versionNumber: row.versionNumber,
    originalName: row.originalName,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    sha256: row.sha256,
    revisionDescription: row.revisionDescription,
    uploadedBy: row.uploadedBy,
    isCurrent: row.isCurrent,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
  };
}

function documentView(
  context: AuthContext,
  row: DocumentRow,
  associations: DocumentView['associations'],
): DocumentView {
  const versions = row.versions.map(versionView);
  return {
    id: row.id,
    reference: row.reference,
    titleEn: row.titleEn,
    titleAr: row.titleAr,
    description: row.description,
    category: {
      id: row.category.id,
      code: row.category.code,
      nameEn: row.category.nameEn,
      nameAr: row.category.nameAr,
      isSensitive: row.category.isSensitive,
    },
    branchId: row.branchId,
    documentType: row.documentType,
    documentDate: row.documentDate?.toISOString() ?? null,
    registrationDate: row.registrationDate.toISOString(),
    effectiveDate: row.effectiveDate?.toISOString() ?? null,
    expiryDate: row.expiryDate?.toISOString() ?? null,
    issuingAuthority: row.issuingAuthority,
    referenceNumber: row.referenceNumber,
    language: row.language,
    confidentiality: row.confidentiality,
    status: row.status,
    ownerDepartment: row.ownerDepartment,
    ownerUserId: row.ownerUserId,
    currentVersionNumber: row.currentVersionNumber,
    isArchived: row.isArchived,
    legalHold: row.legalHold,
    disposedAt: row.disposedAt?.toISOString() ?? null,
    customFields: parseJsonObject(row.customFieldsJson),
    notes: row.notes,
    tags: row.tags.map((tag) => tag.tag),
    versions,
    currentVersion: versions.find((version) => version.isCurrent) ?? versions.at(-1) ?? null,
    associations,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function associationsForView(context: AuthContext, row: DocumentRow) {
  return row.associations
    .filter((association) =>
      canAccessAssociation(context, {
        entityType: association.entityType,
        branchId: association.branchId,
        isActive: association.isActive,
      }),
    )
    .map((association) => {
      const target = ASSOCIATION_TARGETS[association.entityType];
      return {
        id: association.id,
        entityType: association.entityType,
        entityId: association.entityId,
        label: association.label,
        typeLabelEn: target?.labelEn ?? association.entityType,
        typeLabelAr: target?.labelAr ?? association.entityType,
      };
    });
}

async function loadDocument(context: AuthContext, id: string): Promise<DocumentRow> {
  const row = await withSqliteRetry(() =>
    prisma.document.findFirst({
      where: { id, organizationId: context.user.organizationId },
      include: DOCUMENT_INCLUDE,
    }),
  );
  if (!row) throw documentError(404, 'document_not_found', 'Document was not found');
  if (!canAccessDocument(context, row, row.associations)) {
    throw documentError(404, 'document_not_found', 'Document was not found');
  }
  return row;
}

function fileExtension(name: string): string {
  const index = name.lastIndexOf('.');
  return index >= 0 ? name.slice(index).toLowerCase() : '';
}

async function validateFile(
  file: File,
  policy: { maxUploadBytes: number; allowedMimeTypes: string[] },
): Promise<{ mimeType: string }> {
  if (!(file instanceof File) || file.size === 0) {
    throw documentError(400, 'invalid_file', 'A non-empty file is required');
  }
  if (file.size > policy.maxUploadBytes) {
    throw documentError(413, 'file_too_large', 'The file exceeds the configured upload limit');
  }
  if (file.name.includes('\0') || file.name.includes('/') || file.name.includes('\\')) {
    throw documentError(400, 'invalid_filename', 'The file name is not valid');
  }
  if (!policy.allowedMimeTypes.includes(file.type)) {
    throw documentError(415, 'unsupported_type', 'The file type is not allowed');
  }
  const extension = fileExtension(file.name);
  const expected = MIME_EXTENSIONS[file.type] ?? [];
  if (!expected.includes(extension)) {
    throw documentError(415, 'mime_mismatch', 'The file extension does not match its content type');
  }
  const header = Buffer.from(await file.slice(0, 8).arrayBuffer());
  const isZip =
    header[0] === 0x50 && header[1] === 0x4b && (header[2] === 0x03 || header[2] === 0x05);
  const signatures: Record<string, (bytes: Buffer) => boolean> = {
    'application/pdf': (bytes) => bytes.subarray(0, 5).toString('latin1') === '%PDF-',
    'image/png': (bytes) =>
      bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47,
    'image/jpeg': (bytes) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
    'image/tiff': (bytes) =>
      (bytes[0] === 0x49 && bytes[1] === 0x49) || (bytes[0] === 0x4d && bytes[1] === 0x4d),
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': () => isZip,
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': () => isZip,
    'application/vnd.openxmlformats-officedocument.presentationml.presentation': () => isZip,
    'text/plain': (bytes) => !bytes.includes(0),
  };
  const check = signatures[file.type];
  if (check && !check(header)) {
    throw documentError(415, 'mime_mismatch', 'The file content does not match its declared type');
  }
  return { mimeType: file.type };
}

async function storeFile(
  context: AuthContext,
  file: File,
  branchId: string | null,
): Promise<Awaited<ReturnType<typeof saveUpload>>> {
  try {
    return await saveUpload(file, {
      organizationId: context.user.organizationId,
      branchId: branchId ?? undefined,
    });
  } catch (error) {
    if (error instanceof StorageError) {
      const status =
        error.code === 'too-large' ? 413 : error.code === 'unsupported-type' ? 415 : 400;
      throw documentError(status, error.code, error.message);
    }
    throw error;
  }
}

function parseMetadata(form: FormData): Record<string, unknown> {
  const raw = form.get('metadata');
  if (typeof raw !== 'string' || !raw.trim()) {
    throw documentError(400, 'metadata_required', 'Document metadata is required');
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('not an object');
    }
    return parsed as Record<string, unknown>;
  } catch {
    throw documentError(400, 'invalid_metadata', 'Document metadata is not valid JSON');
  }
}

function validateCustomFields(
  category: { customFieldsJson: string },
  value: unknown,
): Record<string, string | number | boolean> {
  const allowed = new Set(parseJsonArray(category.customFieldsJson));
  const source =
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  const result: Record<string, string | number | boolean> = {};
  for (const [key, entry] of Object.entries(source)) {
    if (!allowed.has(key)) {
      throw documentError(400, 'invalid_custom_field', `Custom field ${key} is not permitted`);
    }
    if (typeof entry === 'string') result[key] = entry.slice(0, 500);
    else if (typeof entry === 'number' || typeof entry === 'boolean') result[key] = entry;
    else throw documentError(400, 'invalid_custom_field', `Custom field ${key} is invalid`);
  }
  return result;
}

function assertStatusTransition(from: string, to: DocumentStatus): void {
  if (!DOCUMENT_STATUS_TRANSITIONS[from as DocumentStatus]?.includes(to)) {
    throw documentError(409, 'invalid_status', `Document cannot move from ${from} to ${to}`);
  }
}

async function createDocumentRecord(
  context: AuthContext,
  form: FormData,
  branchIdOverride?: string | null,
): Promise<DocumentView> {
  const body = parseMetadata(form);
  const file = form.get('file');
  if (!(file instanceof File)) throw documentError(400, 'file_required', 'A file is required');
  const titleEn = requiredString(body.titleEn, 'English title', 200);
  const titleAr = requiredString(body.titleAr, 'Arabic title', 200);
  const categoryId = requiredString(body.categoryId, 'Category', 100);
  const branchId =
    branchIdOverride !== undefined
      ? branchIdOverride
      : body.branchId === undefined || body.branchId === null || body.branchId === ''
        ? null
        : requiredString(body.branchId, 'Branch', 100);
  if (branchId) await assertBranchAccess(context, branchId);
  const category = await withSqliteRetry(() =>
    prisma.documentCategory.findFirst({
      where: { id: categoryId, organizationId: context.user.organizationId, isActive: true },
    }),
  );
  if (!category) throw documentError(404, 'category_not_found', 'Document category was not found');
  if (!canAccessCategory(context, category)) {
    throw documentError(403, 'forbidden', 'You cannot use this document category');
  }
  const confidentiality = String(
    body.confidentiality ?? category.defaultConfidentiality,
  ).toUpperCase();
  if (!CONFIDENTIALITY_LEVELS.includes(confidentiality as ConfidentialityLevel)) {
    throw documentError(400, 'invalid_confidentiality', 'Confidentiality level is invalid');
  }
  const policy = await resolveUploadPolicy(
    context,
    branchId,
    parseJsonArray(category.allowedMimeTypesJson),
  );
  await validateFile(file, policy);
  const associations = normalizeAssociationInput(body.associations ?? []);
  const tags = stringArray(body.tags, 'Tags').map(normalizeTag).filter(Boolean).slice(0, 20);
  const customFields = validateCustomFields(category, body.customFields);
  const settings = await getDocumentSettings(context, branchId);
  const stored = await storeFile(context, file, branchId);
  try {
    const created = await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const attachment = await tx.attachment.create({
          data: {
            organizationId: context.user.organizationId,
            branchId,
            originalName: stored.originalName,
            storedName: stored.storedName,
            mimeType: stored.mimeType,
            sizeBytes: stored.sizeBytes,
            sha256: stored.sha256,
            storagePath: stored.storagePath,
          },
        });
        const reference = await nextDocumentReference(
          tx,
          context.user.organizationId,
          settings.referencePrefix,
        );
        const document = await tx.document.create({
          data: {
            organizationId: context.user.organizationId,
            branchId,
            reference,
            titleEn,
            titleAr,
            description: optionalString(body.description, 4000),
            categoryId: category.id,
            documentType: optionalString(body.documentType, 120),
            documentDate: parseDate(body.documentDate, 'Document date'),
            effectiveDate: parseDate(body.effectiveDate, 'Effective date'),
            expiryDate: parseDate(body.expiryDate, 'Expiry date'),
            issuingAuthority: optionalString(body.issuingAuthority, 200),
            referenceNumber: optionalString(body.referenceNumber, 120),
            language: optionalString(body.language, 8) ?? 'ar',
            confidentiality,
            status: 'DRAFT',
            ownerDepartment: optionalString(body.ownerDepartment, 160),
            ownerUserId: optionalString(body.ownerUserId, 100),
            accessRoleCodesJson: JSON.stringify(stringArray(body.accessRoleCodes, 'Access roles')),
            customFieldsJson: JSON.stringify(customFields),
            notes: optionalString(body.notes, 4000),
            createdBy: context.user.id,
          },
        });
        await tx.documentVersion.create({
          data: {
            organizationId: context.user.organizationId,
            documentId: document.id,
            versionNumber: 1,
            attachmentId: attachment.id,
            revisionDescription: optionalString(body.revisionDescription, 500) ?? 'Initial version',
            uploadedBy: context.user.id,
            isCurrent: true,
            originalName: stored.originalName,
            mimeType: stored.mimeType,
            sizeBytes: stored.sizeBytes,
            sha256: stored.sha256,
          },
        });
        const uniqueTags = [...new Set(tags)];
        if (uniqueTags.length > 0) {
          await tx.documentTag.createMany({
            data: uniqueTags.map((tag) => ({
              organizationId: context.user.organizationId,
              documentId: document.id,
              tag,
            })),
          });
        }
        if (associations.length > 0) {
          await createAssociations(tx, context, document.id, branchId, associations);
        }
        await recordDocumentAudit(tx, context, {
          branchId,
          documentId: document.id,
          action: DOCUMENT_AUDIT_ACTIONS.created,
          details: { reference, categoryId: category.id, version: 1 },
        });
        await recordDocumentAudit(tx, context, {
          branchId,
          documentId: document.id,
          action: DOCUMENT_AUDIT_ACTIONS.versionCreated,
          details: { version: 1, sha256: stored.sha256 },
        });
        return document.id;
      }),
    );
    return getDocument(context, created);
  } catch (error) {
    await deleteUpload(stored.storagePath).catch(() => undefined);
    throw error;
  }
}

export async function createDocument(context: AuthContext, form: FormData): Promise<DocumentView> {
  assertPermission(context, DOCUMENT_PERMISSIONS.documentCreate);
  return createDocumentRecord(context, form);
}

export async function bulkCreateDocuments(
  context: AuthContext,
  form: FormData,
): Promise<{ created: DocumentView[]; errors: Array<{ fileName: string; message: string }> }> {
  assertPermission(context, DOCUMENT_PERMISSIONS.bulkImport);
  assertPermission(context, DOCUMENT_PERMISSIONS.documentCreate);
  const files = form.getAll('files').filter((file): file is File => file instanceof File);
  if (files.length === 0)
    throw documentError(400, 'file_required', 'At least one file is required');
  if (files.length > 20)
    throw documentError(400, 'too_many_files', 'A maximum of 20 files is allowed');
  const metadata = form.get('metadata');
  const created: DocumentView[] = [];
  const errors: Array<{ fileName: string; message: string }> = [];
  for (const file of files) {
    const single = new FormData();
    single.set('metadata', typeof metadata === 'string' ? metadata : '{}');
    single.set('file', file);
    try {
      created.push(await createDocumentRecord(context, single));
    } catch (error) {
      errors.push({
        fileName: file.name,
        message: error instanceof Error ? error.message : 'Registration failed',
      });
    }
  }
  return { created, errors };
}

export async function getDocument(context: AuthContext, id: string): Promise<DocumentView> {
  assertPermission(context, DOCUMENT_PERMISSIONS.documentView);
  const row = await loadDocument(context, id);
  return documentView(context, row, associationsForView(context, row));
}

export interface DocumentListQuery {
  page?: number;
  pageSize?: number;
  search?: string;
  categoryId?: string;
  status?: string;
  confidentiality?: string;
  branchId?: string;
  tag?: string;
  archived?: boolean;
  from?: string;
  to?: string;
  expiringDays?: number;
  sort?: 'newest' | 'oldest' | 'title' | 'reference';
}

export async function listDocuments(
  context: AuthContext,
  query: DocumentListQuery,
): Promise<{ items: DocumentView[]; total: number; page: number; pageSize: number }> {
  assertPermission(context, DOCUMENT_PERMISSIONS.documentView);
  const branches = await accessibleBranchIds(context);
  const { skip, take, page, pageSize } = pageParams(query.page, query.pageSize);
  const accessAndSearch: Prisma.DocumentWhereInput[] = [];
  if (!context.allBranches) {
    accessAndSearch.push({ OR: [{ branchId: null }, { branchId: { in: branches } }] });
  }
  if (query.search) {
    accessAndSearch.push({
      OR: [
        { titleEn: { contains: query.search } },
        { titleAr: { contains: query.search } },
        { reference: { contains: query.search } },
        { description: { contains: query.search } },
        { referenceNumber: { contains: query.search } },
        { issuingAuthority: { contains: query.search } },
      ],
    });
  }
  const where: Prisma.DocumentWhereInput = {
    organizationId: context.user.organizationId,
    ...(accessAndSearch.length > 0 ? { AND: accessAndSearch } : {}),
    ...(query.categoryId ? { categoryId: query.categoryId } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.confidentiality ? { confidentiality: query.confidentiality } : {}),
    ...(query.branchId ? { branchId: query.branchId } : {}),
    ...(query.archived === undefined ? {} : { isArchived: query.archived }),
    ...(query.tag ? { tags: { some: { tag: normalizeTag(query.tag) } } } : {}),
    ...(query.from || query.to ? { registrationDate: dateRangeFilter(query.from, query.to) } : {}),
    ...(query.expiringDays
      ? {
          expiryDate: {
            gte: dateOnly(new Date()),
            lte: dateOnly(new Date(Date.now() + query.expiringDays * 86_400_000)),
          },
        }
      : {}),
  };
  const orderBy: Prisma.DocumentOrderByWithRelationInput[] =
    query.sort === 'oldest'
      ? [{ createdAt: 'asc' }]
      : query.sort === 'title'
        ? [{ titleEn: 'asc' }]
        : query.sort === 'reference'
          ? [{ reference: 'asc' }]
          : [{ createdAt: 'desc' }];
  const rows = await withSqliteRetry(() =>
    prisma.document.findMany({
      where,
      include: DOCUMENT_INCLUDE,
      orderBy,
      take: 500,
    }),
  );
  const accessible = rows.filter((row) => canAccessDocument(context, row, row.associations));
  const items = accessible
    .slice(skip, skip + take)
    .map((row) => documentView(context, row, associationsForView(context, row)));
  return { items, total: accessible.length, page, pageSize };
}

export async function updateDocument(
  context: AuthContext,
  id: string,
  input: unknown,
): Promise<DocumentView> {
  assertPermission(context, DOCUMENT_PERMISSIONS.documentUpdate);
  const row = await loadDocument(context, id);
  const body = input as Record<string, unknown>;
  if (row.disposedAt)
    throw documentError(409, 'document_disposed', 'A disposed document cannot be edited');
  const categoryId =
    body.categoryId === undefined
      ? row.categoryId
      : requiredString(body.categoryId, 'Category', 100);
  const category = await withSqliteRetry(() =>
    prisma.documentCategory.findFirst({
      where: { id: categoryId, organizationId: context.user.organizationId, isActive: true },
    }),
  );
  if (!category) throw documentError(404, 'category_not_found', 'Document category was not found');
  if (!canAccessCategory(context, category)) {
    throw documentError(403, 'forbidden', 'You cannot use this document category');
  }
  const confidentiality =
    body.confidentiality === undefined
      ? row.confidentiality
      : String(body.confidentiality).toUpperCase();
  if (!CONFIDENTIALITY_LEVELS.includes(confidentiality as ConfidentialityLevel)) {
    throw documentError(400, 'invalid_confidentiality', 'Confidentiality level is invalid');
  }
  const customFields =
    body.customFields === undefined
      ? row.customFieldsJson
      : JSON.stringify(validateCustomFields(category, body.customFields));
  const tags =
    body.tags === undefined
      ? null
      : stringArray(body.tags, 'Tags').map(normalizeTag).filter(Boolean).slice(0, 20);
  await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      await tx.document.update({
        where: { id: row.id },
        data: {
          titleEn:
            body.titleEn === undefined
              ? row.titleEn
              : requiredString(body.titleEn, 'English title', 200),
          titleAr:
            body.titleAr === undefined
              ? row.titleAr
              : requiredString(body.titleAr, 'Arabic title', 200),
          description:
            body.description === undefined
              ? row.description
              : optionalString(body.description, 4000),
          categoryId: category.id,
          documentType:
            body.documentType === undefined
              ? row.documentType
              : optionalString(body.documentType, 120),
          documentDate:
            body.documentDate === undefined
              ? row.documentDate
              : parseDate(body.documentDate, 'Document date'),
          effectiveDate:
            body.effectiveDate === undefined
              ? row.effectiveDate
              : parseDate(body.effectiveDate, 'Effective date'),
          expiryDate:
            body.expiryDate === undefined
              ? row.expiryDate
              : parseDate(body.expiryDate, 'Expiry date'),
          issuingAuthority:
            body.issuingAuthority === undefined
              ? row.issuingAuthority
              : optionalString(body.issuingAuthority, 200),
          referenceNumber:
            body.referenceNumber === undefined
              ? row.referenceNumber
              : optionalString(body.referenceNumber, 120),
          language:
            body.language === undefined
              ? row.language
              : (optionalString(body.language, 8) ?? row.language),
          confidentiality,
          ownerDepartment:
            body.ownerDepartment === undefined
              ? row.ownerDepartment
              : optionalString(body.ownerDepartment, 160),
          ownerUserId:
            body.ownerUserId === undefined
              ? row.ownerUserId
              : optionalString(body.ownerUserId, 100),
          accessRoleCodesJson:
            body.accessRoleCodes === undefined
              ? row.accessRoleCodesJson
              : JSON.stringify(stringArray(body.accessRoleCodes, 'Access roles')),
          customFieldsJson: customFields,
          notes: body.notes === undefined ? row.notes : optionalString(body.notes, 4000),
          updatedBy: context.user.id,
        },
      });
      if (tags) {
        await tx.documentTag.deleteMany({ where: { documentId: row.id } });
        const uniqueTags = [...new Set(tags)];
        if (uniqueTags.length > 0) {
          await tx.documentTag.createMany({
            data: uniqueTags.map((tag) => ({
              organizationId: context.user.organizationId,
              documentId: row.id,
              tag,
            })),
          });
        }
      }
      await recordDocumentAudit(tx, context, {
        branchId: row.branchId,
        documentId: row.id,
        action: DOCUMENT_AUDIT_ACTIONS.updated,
        details: {
          before: { titleEn: row.titleEn, status: row.status, categoryId: row.categoryId },
          after: { titleEn: body.titleEn ?? row.titleEn, categoryId: category.id },
        },
      });
    }),
  );
  return getDocument(context, id);
}

export async function addDocumentVersion(
  context: AuthContext,
  documentId: string,
  form: FormData,
): Promise<DocumentView> {
  assertPermission(context, DOCUMENT_PERMISSIONS.documentVersion);
  const row = await loadDocument(context, documentId);
  if (row.disposedAt)
    throw documentError(409, 'document_disposed', 'A disposed document cannot be versioned');
  const file = form.get('file');
  if (!(file instanceof File)) throw documentError(400, 'file_required', 'A file is required');
  const policy = await resolveUploadPolicy(
    context,
    row.branchId,
    parseJsonArray(row.category.allowedMimeTypesJson),
  );
  await validateFile(file, policy);
  const revisionDescription = optionalString(form.get('revisionDescription'), 500) ?? 'Revision';
  const stored = await storeFile(context, file, row.branchId);
  try {
    await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const attachment = await tx.attachment.create({
          data: {
            organizationId: context.user.organizationId,
            branchId: row.branchId,
            originalName: stored.originalName,
            storedName: stored.storedName,
            mimeType: stored.mimeType,
            sizeBytes: stored.sizeBytes,
            sha256: stored.sha256,
            storagePath: stored.storagePath,
          },
        });
        const nextVersion = row.currentVersionNumber + 1;
        await tx.documentVersion.updateMany({
          where: { documentId: row.id, isCurrent: true },
          data: { isCurrent: false, status: 'SUPERSEDED' },
        });
        await tx.documentVersion.create({
          data: {
            organizationId: context.user.organizationId,
            documentId: row.id,
            versionNumber: nextVersion,
            attachmentId: attachment.id,
            revisionDescription,
            uploadedBy: context.user.id,
            isCurrent: true,
            originalName: stored.originalName,
            mimeType: stored.mimeType,
            sizeBytes: stored.sizeBytes,
            sha256: stored.sha256,
          },
        });
        await tx.document.update({
          where: { id: row.id },
          data: {
            currentVersionNumber: nextVersion,
            status: 'DRAFT',
            updatedBy: context.user.id,
          },
        });
        await recordDocumentAudit(tx, context, {
          branchId: row.branchId,
          documentId: row.id,
          action: DOCUMENT_AUDIT_ACTIONS.versionCreated,
          details: { version: nextVersion, sha256: stored.sha256, revisionDescription },
        });
      }),
    );
    return getDocument(context, documentId);
  } catch (error) {
    await deleteUpload(stored.storagePath).catch(() => undefined);
    throw error;
  }
}

export async function restoreDocumentVersion(
  context: AuthContext,
  documentId: string,
  versionId: string,
): Promise<DocumentView> {
  assertPermission(context, DOCUMENT_PERMISSIONS.documentVersion);
  const row = await loadDocument(context, documentId);
  if (row.disposedAt)
    throw documentError(409, 'document_disposed', 'A disposed document cannot be versioned');
  const source = row.versions.find((version) => version.id === versionId);
  if (!source) throw documentError(404, 'version_not_found', 'Document version was not found');
  const attachment = await withSqliteRetry(() =>
    prisma.attachment.findFirst({
      where: { id: source.attachmentId, organizationId: context.user.organizationId },
    }),
  );
  if (!attachment) throw documentError(404, 'version_not_found', 'Document version was not found');
  const stored = await copyUpload(attachment.storagePath, {
    organizationId: context.user.organizationId,
    branchId: row.branchId ?? undefined,
  });
  try {
    await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const copied = await tx.attachment.create({
          data: {
            organizationId: context.user.organizationId,
            branchId: row.branchId,
            originalName: source.originalName,
            storedName: stored.storedName,
            mimeType: source.mimeType,
            sizeBytes: stored.sizeBytes,
            sha256: stored.sha256,
            storagePath: stored.storagePath,
          },
        });
        const nextVersion = row.currentVersionNumber + 1;
        await tx.documentVersion.updateMany({
          where: { documentId: row.id, isCurrent: true },
          data: { isCurrent: false, status: 'SUPERSEDED' },
        });
        await tx.documentVersion.create({
          data: {
            organizationId: context.user.organizationId,
            documentId: row.id,
            versionNumber: nextVersion,
            attachmentId: copied.id,
            revisionDescription: `Restored from version ${source.versionNumber}`,
            uploadedBy: context.user.id,
            isCurrent: true,
            originalName: source.originalName,
            mimeType: source.mimeType,
            sizeBytes: stored.sizeBytes,
            sha256: stored.sha256,
          },
        });
        await tx.document.update({
          where: { id: row.id },
          data: { currentVersionNumber: nextVersion, status: 'DRAFT', updatedBy: context.user.id },
        });
        await recordDocumentAudit(tx, context, {
          branchId: row.branchId,
          documentId: row.id,
          action: DOCUMENT_AUDIT_ACTIONS.versionRestored,
          details: { restoredFrom: source.versionNumber, version: nextVersion },
        });
      }),
    );
    return getDocument(context, documentId);
  } catch (error) {
    await deleteUpload(stored.storagePath).catch(() => undefined);
    throw error;
  }
}

async function transitionStatus(
  context: AuthContext,
  documentId: string,
  target: DocumentStatus,
  options: {
    action: string;
    actorRole: string;
    comments?: string | null;
    branchId?: string | null;
  } = {
    action: 'UPDATE',
    actorRole: 'REVIEWER',
  },
): Promise<DocumentView> {
  const row = await loadDocument(context, documentId);
  assertStatusTransition(row.status, target);
  await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      await tx.document.update({
        where: { id: row.id },
        data: {
          status: target,
          updatedBy: context.user.id,
          ...(target === 'ARCHIVED'
            ? { isArchived: true, archivedAt: new Date(), archivedBy: context.user.id }
            : {}),
        },
      });
      await tx.documentApproval.create({
        data: {
          organizationId: context.user.organizationId,
          documentId: row.id,
          versionNumber: row.currentVersionNumber,
          action: options.action,
          actorRole: options.actorRole,
          actorId: context.user.id,
          comments: options.comments ?? null,
        },
      });
      await recordDocumentAudit(tx, context, {
        branchId: row.branchId,
        documentId: row.id,
        action: options.action,
        details: { from: row.status, to: target, comments: options.comments ?? null },
      });
    }),
  );
  return getDocument(context, documentId);
}

export async function submitDocument(context: AuthContext, id: string): Promise<DocumentView> {
  assertPermission(context, DOCUMENT_PERMISSIONS.documentApprove);
  return transitionStatus(context, id, 'PENDING_REVIEW', {
    action: DOCUMENT_AUDIT_ACTIONS.submitted,
    actorRole: 'SUBMITTER',
  });
}

export async function reviewDocument(
  context: AuthContext,
  id: string,
  input: { decision: 'APPROVE' | 'REJECT' | 'RETURN'; comments?: string | null },
): Promise<DocumentView> {
  assertPermission(context, DOCUMENT_PERMISSIONS.documentApprove);
  const row = await loadDocument(context, id);
  if (row.status !== 'PENDING_REVIEW') {
    throw documentError(409, 'invalid_status', 'The document is not pending review');
  }
  const settings = await getDocumentSettings(context, row.branchId);
  if (settings.separationOfDuties && row.createdBy === context.user.id) {
    throw documentError(403, 'separation_of_duties', 'You cannot approve a document you created');
  }
  if (!input.comments?.trim() && input.decision !== 'APPROVE') {
    throw documentError(400, 'comments_required', 'A reason is required for this decision');
  }
  const target: DocumentStatus =
    input.decision === 'APPROVE' ? 'APPROVED' : input.decision === 'REJECT' ? 'REJECTED' : 'DRAFT';
  const action =
    input.decision === 'APPROVE'
      ? DOCUMENT_AUDIT_ACTIONS.approved
      : input.decision === 'REJECT'
        ? DOCUMENT_AUDIT_ACTIONS.rejected
        : DOCUMENT_AUDIT_ACTIONS.updated;
  return transitionStatus(context, id, target, {
    action,
    actorRole: 'REVIEWER',
    comments: input.comments ?? null,
  });
}

export async function activateDocument(context: AuthContext, id: string): Promise<DocumentView> {
  assertPermission(context, DOCUMENT_PERMISSIONS.documentApprove);
  return transitionStatus(context, id, 'ACTIVE', {
    action: DOCUMENT_AUDIT_ACTIONS.approved,
    actorRole: 'REVIEWER',
  });
}

export async function archiveDocument(context: AuthContext, id: string): Promise<DocumentView> {
  assertPermission(context, DOCUMENT_PERMISSIONS.documentArchive);
  return transitionStatus(context, id, 'ARCHIVED', {
    action: DOCUMENT_AUDIT_ACTIONS.archived,
    actorRole: 'ARCHIVIST',
  });
}

export async function restoreArchivedDocument(
  context: AuthContext,
  id: string,
): Promise<DocumentView> {
  assertPermission(context, DOCUMENT_PERMISSIONS.documentRestore);
  const row = await loadDocument(context, id);
  if (row.disposedAt)
    throw documentError(409, 'document_disposed', 'A disposed document cannot be restored');
  if (!row.isArchived) throw documentError(409, 'not_archived', 'The document is not archived');
  await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      await tx.document.update({
        where: { id: row.id },
        data: {
          isArchived: false,
          archivedAt: null,
          archivedBy: null,
          status: 'ACTIVE',
          updatedBy: context.user.id,
        },
      });
      await tx.documentRetentionEvent.create({
        data: {
          organizationId: context.user.organizationId,
          documentId: row.id,
          eventType: 'RESTORED',
          previousStatus: row.status,
          newStatus: 'ACTIVE',
          actorId: context.user.id,
        },
      });
      await recordDocumentAudit(tx, context, {
        branchId: row.branchId,
        documentId: row.id,
        action: DOCUMENT_AUDIT_ACTIONS.restored,
        details: { from: row.status, to: 'ACTIVE' },
      });
    }),
  );
  return getDocument(context, id);
}

export async function assignRetention(
  context: AuthContext,
  id: string,
  input: {
    policyId?: string | null;
    retentionStartDate?: string | null;
    reviewDate?: string | null;
    legalHold?: boolean;
    reason?: string | null;
  },
): Promise<DocumentView> {
  assertPermission(context, DOCUMENT_PERMISSIONS.retentionManage);
  const row = await loadDocument(context, id);
  if (row.disposedAt)
    throw documentError(409, 'document_disposed', 'A disposed document cannot be changed');
  const policyId = input.policyId ?? null;
  if (policyId) {
    const policy = await withSqliteRetry(() =>
      prisma.documentRetentionPolicy.findFirst({
        where: { id: policyId, organizationId: context.user.organizationId, isActive: true },
      }),
    );
    if (!policy) throw documentError(404, 'policy_not_found', 'Retention policy was not found');
  }
  await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      await tx.document.update({
        where: { id: row.id },
        data: {
          retentionPolicyId: policyId,
          retentionStartDate: parseDate(input.retentionStartDate, 'Retention start date'),
          reviewDate: parseDate(input.reviewDate, 'Review date'),
          legalHold: input.legalHold ?? row.legalHold,
          updatedBy: context.user.id,
        },
      });
      await tx.documentRetentionEvent.create({
        data: {
          organizationId: context.user.organizationId,
          documentId: row.id,
          eventType: input.legalHold ? 'LEGAL_HOLD_SET' : 'RETENTION_ASSIGNED',
          previousStatus: row.status,
          newStatus: row.status,
          reason: input.reason ?? null,
          actorId: context.user.id,
        },
      });
      await recordDocumentAudit(tx, context, {
        branchId: row.branchId,
        documentId: row.id,
        action: DOCUMENT_AUDIT_ACTIONS.retentionAssigned,
        details: { policyId, legalHold: input.legalHold ?? row.legalHold },
      });
    }),
  );
  return getDocument(context, id);
}

export async function approveDisposal(
  context: AuthContext,
  id: string,
  reason: string,
): Promise<DocumentView> {
  assertPermission(context, DOCUMENT_PERMISSIONS.documentDispose);
  const row = await loadDocument(context, id);
  if (row.disposedAt)
    throw documentError(409, 'document_disposed', 'The document has already been disposed');
  if (row.legalHold)
    throw documentError(409, 'legal_hold', 'A document under legal hold cannot be disposed');
  if (!reason.trim()) throw documentError(400, 'reason_required', 'A disposal reason is required');
  await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      await tx.document.update({
        where: { id: row.id },
        data: {
          disposalApprovedAt: new Date(),
          disposalApprovedBy: context.user.id,
          updatedBy: context.user.id,
        },
      });
      await tx.documentRetentionEvent.create({
        data: {
          organizationId: context.user.organizationId,
          documentId: row.id,
          eventType: 'DISPOSAL_APPROVED',
          previousStatus: row.status,
          newStatus: row.status,
          reason,
          actorId: context.user.id,
        },
      });
      await recordDocumentAudit(tx, context, {
        branchId: row.branchId,
        documentId: row.id,
        action: DOCUMENT_AUDIT_ACTIONS.disposalApproved,
        details: { reason },
      });
    }),
  );
  return getDocument(context, id);
}

export async function disposeDocument(
  context: AuthContext,
  id: string,
  reason: string,
): Promise<DocumentView> {
  assertPermission(context, DOCUMENT_PERMISSIONS.documentDispose);
  const row = await loadDocument(context, id);
  if (row.disposedAt)
    throw documentError(409, 'document_disposed', 'The document has already been disposed');
  if (row.legalHold)
    throw documentError(409, 'legal_hold', 'A document under legal hold cannot be disposed');
  if (!row.disposalApprovedAt) {
    throw documentError(
      409,
      'disposal_not_approved',
      'Disposal must be approved before it is recorded',
    );
  }
  if (!reason.trim()) throw documentError(400, 'reason_required', 'A disposal reason is required');
  const attachments = await withSqliteRetry(() =>
    prisma.attachment.findMany({
      where: {
        organizationId: context.user.organizationId,
        id: { in: row.versions.map((version) => version.attachmentId) },
      },
      select: { storagePath: true },
    }),
  );
  await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      await tx.document.update({
        where: { id: row.id },
        data: {
          disposedAt: new Date(),
          disposedBy: context.user.id,
          status: 'CANCELLED',
          isArchived: true,
          updatedBy: context.user.id,
        },
      });
      await tx.documentRetentionEvent.create({
        data: {
          organizationId: context.user.organizationId,
          documentId: row.id,
          eventType: 'DISPOSED',
          previousStatus: row.status,
          newStatus: 'CANCELLED',
          reason,
          actorId: context.user.id,
        },
      });
      await recordDocumentAudit(tx, context, {
        branchId: row.branchId,
        documentId: row.id,
        action: DOCUMENT_AUDIT_ACTIONS.disposed,
        details: { reason, filesRemoved: attachments.length },
      });
    }),
  );
  await Promise.all(
    attachments.map((attachment) => deleteUpload(attachment.storagePath).catch(() => undefined)),
  );
  return getDocument(context, id);
}

export async function getDocumentVersions(
  context: AuthContext,
  id: string,
): Promise<DocumentVersionView[]> {
  assertPermission(context, DOCUMENT_PERMISSIONS.documentView);
  const row = await loadDocument(context, id);
  return row.versions.map(versionView);
}

export interface DocumentFile {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  stream: ReadableStream<Uint8Array>;
}

export async function getDocumentFile(
  context: AuthContext,
  id: string,
  input: {
    versionId?: string | null;
    action: 'download' | 'preview';
    ipAddress?: string | null;
    userAgent?: string | null;
  },
): Promise<DocumentFile> {
  assertPermission(
    context,
    input.action === 'preview'
      ? DOCUMENT_PERMISSIONS.documentPreview
      : DOCUMENT_PERMISSIONS.documentDownload,
  );
  const row = await loadDocument(context, id);
  const version = input.versionId
    ? row.versions.find((item) => item.id === input.versionId)
    : row.versions.find((item) => item.isCurrent);
  if (!version) throw documentError(404, 'version_not_found', 'Document version was not found');
  if (input.action === 'preview' && !PREVIEWABLE_MIME_TYPES.has(version.mimeType)) {
    throw documentError(415, 'preview_unsupported', 'This document type cannot be previewed');
  }
  const attachment = await withSqliteRetry(() =>
    prisma.attachment.findFirst({
      where: { id: version.attachmentId, organizationId: context.user.organizationId },
    }),
  );
  if (!attachment)
    throw documentError(404, 'document_file_not_found', 'The document file was not found');
  const stream = await openUploadStream(attachment.storagePath).catch((error) => {
    if (error instanceof StorageError) {
      throw documentError(404, 'document_file_not_found', 'The document file was not found');
    }
    throw error;
  });
  await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      await tx.documentAccessLog.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: row.branchId,
          documentId: row.id,
          versionId: version.id,
          userId: context.user.id,
          action: input.action === 'preview' ? 'PREVIEW' : 'DOWNLOAD',
          ipAddress: input.ipAddress ?? null,
          userAgent: input.userAgent ?? null,
        },
      });
      await recordDocumentAudit(tx, context, {
        branchId: row.branchId,
        documentId: row.id,
        action:
          input.action === 'preview'
            ? DOCUMENT_AUDIT_ACTIONS.previewed
            : DOCUMENT_AUDIT_ACTIONS.downloaded,
        details: { version: version.versionNumber, mimeType: version.mimeType },
      });
    }),
  );
  return {
    fileName: version.originalName,
    mimeType: version.mimeType,
    sizeBytes: version.sizeBytes,
    stream,
  };
}

export async function getDocumentDashboard(context: AuthContext) {
  assertPermission(context, DOCUMENT_PERMISSIONS.dashboardView);
  const branches = await accessibleBranchIds(context);
  const rows = await withSqliteRetry(() =>
    prisma.document.findMany({
      where: {
        organizationId: context.user.organizationId,
        ...(context.allBranches
          ? {}
          : { OR: [{ branchId: null }, { branchId: { in: branches } }] }),
      },
      include: DOCUMENT_INCLUDE,
      orderBy: { createdAt: 'desc' },
      take: 1000,
    }),
  );
  const accessible = rows.filter((row) => canAccessDocument(context, row, row.associations));
  const byCategory = new Map<string, number>();
  const byBranch = new Map<string, number>();
  const byStatus = new Map<string, number>();
  for (const row of accessible) {
    byCategory.set(row.categoryId, (byCategory.get(row.categoryId) ?? 0) + 1);
    const branchKey = row.branchId ?? 'organization';
    byBranch.set(branchKey, (byBranch.get(branchKey) ?? 0) + 1);
    byStatus.set(row.status, (byStatus.get(row.status) ?? 0) + 1);
  }
  const now = Date.now();
  const expiring = accessible.filter(
    (row) =>
      row.expiryDate &&
      row.expiryDate.getTime() >= now &&
      row.expiryDate.getTime() <= now + 30 * 86_400_000,
  );
  return {
    total: accessible.length,
    byCategory: [...byCategory.entries()].map(([categoryId, count]) => ({ categoryId, count })),
    byBranch: [...byBranch.entries()].map(([branchId, count]) => ({ branchId, count })),
    byStatus: [...byStatus.entries()].map(([status, count]) => ({ status, count })),
    pendingApprovals: accessible.filter((row) => row.status === 'PENDING_REVIEW').length,
    expiring: expiring.map((row) => ({
      id: row.id,
      reference: row.reference,
      titleEn: row.titleEn,
      titleAr: row.titleAr,
      expiryDate: row.expiryDate?.toISOString() ?? null,
    })),
    recentlyAdded: accessible.slice(0, 8).map((row) => ({
      id: row.id,
      reference: row.reference,
      titleEn: row.titleEn,
      titleAr: row.titleAr,
      status: row.status,
      createdAt: row.createdAt.toISOString(),
    })),
    recentlyArchived: accessible
      .filter((row) => row.isArchived)
      .slice(0, 8)
      .map((row) => ({
        id: row.id,
        reference: row.reference,
        titleEn: row.titleEn,
        titleAr: row.titleAr,
        archivedAt: row.archivedAt?.toISOString() ?? null,
      })),
  };
}

export async function scanDocumentIntegrity(context: AuthContext) {
  assertPermission(context, DOCUMENT_PERMISSIONS.integrityView);
  const branches = await accessibleBranchIds(context);
  const versions = await withSqliteRetry(() =>
    prisma.documentVersion.findMany({
      where: {
        organizationId: context.user.organizationId,
        document: {
          disposedAt: null,
          ...(context.allBranches
            ? {}
            : { OR: [{ branchId: null }, { branchId: { in: branches } }] }),
        },
      },
      include: { attachment: true, document: { select: { reference: true } } },
    }),
  );
  const missing: Array<{ documentId: string; reference: string; version: number }> = [];
  const hashMismatches: Array<{ documentId: string; reference: string; version: number }> = [];
  for (const version of versions) {
    if (!(await uploadExists(version.attachment.storagePath))) {
      missing.push({
        documentId: version.documentId,
        reference: version.document.reference,
        version: version.versionNumber,
      });
      continue;
    }
    const hash = await hashUpload(version.attachment.storagePath);
    if (hash !== version.sha256) {
      hashMismatches.push({
        documentId: version.documentId,
        reference: version.document.reference,
        version: version.versionNumber,
      });
    }
  }
  const attachments = await withSqliteRetry(() =>
    prisma.attachment.findMany({
      where: { organizationId: context.user.organizationId },
      select: { storagePath: true },
    }),
  );
  const known = new Set(attachments.map((attachment) => attachment.storagePath));
  const files = await listUploadFiles();
  const orphans = files
    .filter((file) => !known.has(file.storagePath))
    .map((file) => ({ storagePath: file.storagePath, sizeBytes: file.sizeBytes }));
  await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      await recordDocumentAudit(tx, context, {
        action: DOCUMENT_AUDIT_ACTIONS.integrityScanned,
        details: {
          versions: versions.length,
          missing: missing.length,
          hashMismatches: hashMismatches.length,
          orphans: orphans.length,
        },
      });
    }),
  );
  return { versions: versions.length, missing, hashMismatches, orphans };
}

function csvCell(value: unknown): string {
  const text = String(value ?? '');
  const guarded = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${guarded.replaceAll('"', '""')}"`;
}

export async function exportDocumentRegisterCsv(context: AuthContext): Promise<string> {
  assertPermission(context, DOCUMENT_PERMISSIONS.export);
  const { items } = await listDocuments(context, { pageSize: 500, sort: 'newest' });
  const header = [
    'reference',
    'title_en',
    'title_ar',
    'category',
    'branch',
    'status',
    'confidentiality',
    'registration_date',
    'expiry_date',
  ];
  const rows = items.map((item) => [
    item.reference,
    item.titleEn,
    item.titleAr,
    item.category.code,
    item.branchId ?? 'organization',
    item.status,
    item.confidentiality,
    item.registrationDate,
    item.expiryDate ?? '',
  ]);
  const csv = [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\n');
  await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      await recordDocumentAudit(tx, context, {
        action: DOCUMENT_AUDIT_ACTIONS.exported,
        details: { rows: rows.length },
      });
    }),
  );
  return csv;
}
