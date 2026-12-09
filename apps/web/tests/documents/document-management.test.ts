// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PrismaClient } from '@/src/generated/prisma/client';
import type { AuthContext } from '@/lib/security/session';
import { ensureSecurityPermissions } from '@/lib/security/permissions';
import {
  TEST_ORIGIN,
  authHeaders,
  createOrganization,
  createRole,
  createTestDatabase,
  createTestUser,
  loginUser,
  type TestDatabase,
} from '../security/helpers';

let database: TestDatabase;
let prisma: PrismaClient;
let organizationId: string;
let branchAId: string;
let branchBId: string;
let adminUserId: string;
let adminContext: AuthContext;
let reviewerContext: AuthContext;
let branchBContext: AuthContext;
let restrictedContext: AuthContext;
let studentId: string;
let studentCategoryId: string;
let restrictedCategoryId: string;
let adminSession: Awaited<ReturnType<typeof loginUser>>;
let branchBSession: Awaited<ReturnType<typeof loginUser>>;

async function contextFor(email: string): Promise<AuthContext> {
  const session = await loginUser(email);
  const { getSessionFromRequest } = await import('@/lib/security/session');
  const context = await getSessionFromRequest(
    new Request(`${TEST_ORIGIN}/admin`, {
      headers: authHeaders(session.session.token, session.session.csrfToken),
    }),
  );
  if (!context) throw new Error('Session context was not created');
  return context;
}

function pdf(name = 'record.pdf', body = 'Task 023 document content'): File {
  return new File([`%PDF-1.4\n${body}\n%%EOF`], name, { type: 'application/pdf' });
}

function documentForm(input: {
  titleEn?: string;
  titleAr?: string;
  categoryId: string;
  branchId?: string | null;
  confidentiality?: string;
  tags?: string[];
  associations?: Array<{ entityType: string; entityId: string; label?: string }>;
  file?: File;
}): FormData {
  const form = new FormData();
  form.set(
    'metadata',
    JSON.stringify({
      titleEn: input.titleEn ?? 'Student registration record',
      titleAr: input.titleAr ?? 'سجل تسجيل طالب',
      categoryId: input.categoryId,
      branchId: input.branchId ?? null,
      confidentiality: input.confidentiality ?? 'INTERNAL',
      tags: input.tags ?? [],
      associations: input.associations ?? [],
      issuingAuthority: 'School registrar',
      referenceNumber: 'EXT-1',
    }),
  );
  form.set('file', input.file ?? pdf());
  return form;
}

async function createDocument(context: AuthContext, input: Parameters<typeof documentForm>[0]) {
  const { createDocument } = await import('@/lib/documents/documents');
  return createDocument(context, documentForm(input));
}

beforeAll(async () => {
  database = await createTestDatabase('documents-management');
  prisma = database.prisma;
  const organization = await createOrganization(prisma, 'documents-management', 'MAIN');
  organizationId = organization.organizationId;
  branchAId = organization.branchId;
  const branchB = await prisma.branch.create({
    data: {
      organizationId,
      code: 'SECOND',
      nameEn: 'Second branch',
      nameAr: 'الفرع الثاني',
    },
  });
  branchBId = branchB.id;
  await ensureSecurityPermissions(prisma);
  const allPermissions = await prisma.permission.findMany({ select: { code: true } });
  const adminRole = await createRole(
    prisma,
    organizationId,
    'administrator',
    allPermissions.map((permission) => permission.code),
  );
  const admin = await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: 'doc-admin@example.test',
    roleId: adminRole.id,
    allBranches: true,
  });
  adminUserId = admin.id;
  adminContext = await contextFor('doc-admin@example.test');
  adminSession = await loginUser('doc-admin@example.test');

  const reviewerRole = await createRole(prisma, organizationId, 'document-reviewer', [
    'documents.document.view',
    'documents.document.approve',
    'documents.document.download',
    'documents.document.preview',
    'documents.document.archive',
    'documents.document.restore',
    'documents.document.version',
  ]);
  await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: 'doc-reviewer@example.test',
    roleId: reviewerRole.id,
  });
  reviewerContext = await contextFor('doc-reviewer@example.test');

  const branchBRole = await createRole(prisma, organizationId, 'document-branch-b', [
    'documents.document.view',
    'documents.document.download',
    'documents.document.associate',
  ]);
  await createTestUser(prisma, {
    organizationId,
    branchId: branchBId,
    email: 'doc-branch-b@example.test',
    roleId: branchBRole.id,
  });
  branchBContext = await contextFor('doc-branch-b@example.test');
  branchBSession = await loginUser('doc-branch-b@example.test');

  const restrictedRole = await createRole(prisma, organizationId, 'document-restricted', [
    'documents.document.view',
    'documents.document.create',
    'documents.document.download',
  ]);
  await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: 'doc-restricted@example.test',
    roleId: restrictedRole.id,
  });
  restrictedContext = await contextFor('doc-restricted@example.test');

  const { listDocumentCategories } = await import('@/lib/documents/categories');
  const categories = await listDocumentCategories(adminContext, true);
  studentCategoryId = categories.find((category) => category.code === 'STUDENT_RECORDS')?.id ?? '';
  restrictedCategoryId =
    categories.find((category) => category.code === 'STUDENT_RESTRICTED')?.id ?? '';
  expect(studentCategoryId).toBeTruthy();
  expect(restrictedCategoryId).toBeTruthy();

  const profile = await prisma.personProfile.create({
    data: {
      organizationId,
      branchId: branchAId,
      profileType: 'STUDENT',
      referenceCode: 'STU-0001',
      nameEn: 'Test Student',
      nameAr: 'طالب اختبار',
    },
  });
  const student = await prisma.student.create({
    data: {
      organizationId,
      branchId: branchAId,
      personProfileId: profile.id,
      studentNumber: 'STU-0001',
      dateOfBirth: new Date('2012-01-01'),
      gender: 'MALE',
      createdBy: adminUserId,
    },
  });
  studentId = student.id;
});

afterAll(async () => {
  await database.close();
});

describe('document management', () => {
  it('seeds configurable categories and registers numbered documents with immutable versions', async () => {
    const first = await createDocument(adminContext, {
      categoryId: studentCategoryId,
      branchId: branchAId,
      tags: ['Admissions', 'admissions', '2026'],
    });
    expect(first.reference).toBe('DOC-000001');
    expect(first.status).toBe('DRAFT');
    expect(first.currentVersionNumber).toBe(1);
    expect(first.versions).toHaveLength(1);
    expect(first.versions[0]?.sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(first.tags).toEqual(expect.arrayContaining(['admissions', '2026']));

    const second = await createDocument(adminContext, {
      categoryId: studentCategoryId,
      branchId: branchAId,
      titleEn: 'Second record',
    });
    expect(second.reference).toBe('DOC-000002');
  });

  it('rejects a file whose extension or signature does not match the declared type', async () => {
    await expect(
      createDocument(adminContext, {
        categoryId: studentCategoryId,
        branchId: branchAId,
        file: new File(['plain'], 'record.pdf', { type: 'text/plain' }),
      }),
    ).rejects.toMatchObject({ status: 415 });

    await expect(
      createDocument(adminContext, {
        categoryId: studentCategoryId,
        branchId: branchAId,
        file: new File(['not a pdf'], 'record.pdf', { type: 'application/pdf' }),
      }),
    ).rejects.toMatchObject({ status: 415 });
  });

  it('preserves versions and restores an earlier version as a new version', async () => {
    const created = await createDocument(adminContext, {
      categoryId: studentCategoryId,
      branchId: branchAId,
      titleEn: 'Versioned record',
    });
    const { addDocumentVersion, restoreDocumentVersion, getDocument } =
      await import('@/lib/documents/documents');
    const versionForm = new FormData();
    versionForm.set('file', pdf('version-2.pdf', 'second version'));
    versionForm.set('revisionDescription', 'Corrected page');
    const versioned = await addDocumentVersion(adminContext, created.id, versionForm);
    expect(versioned.currentVersionNumber).toBe(2);
    expect(versioned.versions.find((version) => version.versionNumber === 1)?.status).toBe(
      'SUPERSEDED',
    );
    expect(versioned.versions.find((version) => version.versionNumber === 2)?.isCurrent).toBe(true);

    const firstVersion = versioned.versions.find((version) => version.versionNumber === 1);
    expect(firstVersion).toBeTruthy();
    const restored = await restoreDocumentVersion(adminContext, created.id, firstVersion!.id);
    expect(restored.currentVersionNumber).toBe(3);
    expect(restored.versions.find((version) => version.versionNumber === 3)?.sha256).toBe(
      firstVersion!.sha256,
    );
    const detail = await getDocument(adminContext, created.id);
    expect(detail.versions).toHaveLength(3);
  });

  it('enforces separation of duties and the approval lifecycle without deleting history', async () => {
    const created = await createDocument(adminContext, {
      categoryId: studentCategoryId,
      branchId: branchAId,
      titleEn: 'Approval lifecycle',
    });
    const {
      submitDocument,
      reviewDocument,
      activateDocument,
      archiveDocument,
      restoreArchivedDocument,
    } = await import('@/lib/documents/documents');
    await expect(
      reviewDocument(adminContext, created.id, { decision: 'APPROVE' }),
    ).rejects.toMatchObject({ status: 409 });
    const submitted = await submitDocument(adminContext, created.id);
    expect(submitted.status).toBe('PENDING_REVIEW');
    await expect(
      reviewDocument(adminContext, created.id, { decision: 'APPROVE' }),
    ).rejects.toMatchObject({ status: 403 });
    const approved = await reviewDocument(reviewerContext, created.id, { decision: 'APPROVE' });
    expect(approved.status).toBe('APPROVED');
    const active = await activateDocument(reviewerContext, created.id);
    expect(active.status).toBe('ACTIVE');
    const archived = await archiveDocument(reviewerContext, created.id);
    expect(archived.isArchived).toBe(true);
    const restored = await restoreArchivedDocument(reviewerContext, created.id);
    expect(restored.isArchived).toBe(false);
    expect(restored.status).toBe('ACTIVE');

    const approvals = await prisma.documentApproval.findMany({
      where: { documentId: created.id },
      orderBy: { createdAt: 'asc' },
    });
    expect(approvals.map((approval) => approval.action)).toEqual(
      expect.arrayContaining(['documents.approval.submitted', 'documents.approval.approved']),
    );
  });

  it('blocks cross-branch reads and confidential reads without the explicit permission', async () => {
    const created = await createDocument(adminContext, {
      categoryId: studentCategoryId,
      branchId: branchAId,
      titleEn: 'Branch-scoped record',
    });
    const { getDocument, listDocuments } = await import('@/lib/documents/documents');
    await expect(getDocument(branchBContext, created.id)).rejects.toMatchObject({ status: 404 });
    const list = await listDocuments(branchBContext, { pageSize: 50 });
    expect(list.items.find((item) => item.id === created.id)).toBeUndefined();
    const { addDocumentAssociation } = await import('@/lib/documents/associations');
    await expect(
      addDocumentAssociation(branchBContext, created.id, {
        entityType: 'STUDENT',
        entityId: studentId,
      }),
    ).rejects.toMatchObject({ status: 403 });

    const restricted = await createDocument(adminContext, {
      categoryId: restrictedCategoryId,
      branchId: branchAId,
      confidentiality: 'CONFIDENTIAL',
      titleEn: 'Restricted student record',
    });
    await expect(getDocument(restrictedContext, restricted.id)).rejects.toMatchObject({
      status: 404,
    });
    await expect(getDocument(restrictedContext, restricted.id)).rejects.toMatchObject({
      status: 404,
    });
  });

  it('links documents only to authorized business records and hides inaccessible links', async () => {
    const created = await createDocument(adminContext, {
      categoryId: studentCategoryId,
      branchId: branchAId,
      titleEn: 'Linked student record',
      associations: [{ entityType: 'STUDENT', entityId: studentId, label: 'Test Student' }],
    });
    expect(created.associations).toHaveLength(1);
    expect(created.associations[0]?.entityType).toBe('STUDENT');

    const { getDocument } = await import('@/lib/documents/documents');
    await expect(getDocument(restrictedContext, created.id)).rejects.toMatchObject({ status: 404 });

    await expect(
      createDocument(adminContext, {
        categoryId: studentCategoryId,
        branchId: branchAId,
        associations: [{ entityType: 'STUDENT', entityId: 'missing-student' }],
      }),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('logs downloads and refuses unauthorized document access at the route boundary', async () => {
    const created = await createDocument(adminContext, {
      categoryId: studentCategoryId,
      branchId: branchAId,
      titleEn: 'Downloadable record',
    });
    const route = await import('@/app/api/v1/admin/documents/[...path]/route');
    const download = await route.GET(
      new Request(`${TEST_ORIGIN}/api/v1/admin/documents/documents/${created.id}/file`, {
        headers: authHeaders(adminSession.session.token),
      }),
      { params: Promise.resolve({ path: ['documents', created.id, 'file'] }) },
    );
    expect(download.status).toBe(200);
    expect(download.headers.get('content-type')).toBe('application/pdf');
    const body = await download.text();
    expect(body).toContain('%PDF-1.4');
    const access = await prisma.documentAccessLog.findMany({
      where: { documentId: created.id, action: 'DOWNLOAD' },
    });
    expect(access).toHaveLength(1);

    const unauthenticated = await route.GET(
      new Request(`${TEST_ORIGIN}/api/v1/admin/documents/documents`),
      { params: Promise.resolve({ path: ['documents'] }) },
    );
    expect(unauthenticated.status).toBe(401);

    const branchB = await route.GET(
      new Request(`${TEST_ORIGIN}/api/v1/admin/documents/documents/${created.id}`, {
        headers: authHeaders(branchBSession.session.token),
      }),
      { params: Promise.resolve({ path: ['documents', created.id] }) },
    );
    expect(branchB.status).toBe(404);

    const forbiddenDownload = await route.GET(
      new Request(`${TEST_ORIGIN}/api/v1/admin/documents/documents/${created.id}/file`, {
        headers: authHeaders(branchBSession.session.token),
      }),
      { params: Promise.resolve({ path: ['documents', created.id, 'file'] }) },
    );
    expect(forbiddenDownload.status).toBe(404);

    const noCsrf = await route.POST(
      new Request(`${TEST_ORIGIN}/api/v1/admin/documents/documents`, {
        method: 'POST',
        headers: authHeaders(adminSession.session.token),
        body: documentForm({ categoryId: studentCategoryId, branchId: branchAId }),
      }),
      { params: Promise.resolve({ path: ['documents'] }) },
    );
    expect(noCsrf.status).toBe(403);
  });

  it('creates and applies retention policies, legal holds, and controlled disposal', async () => {
    const created = await createDocument(adminContext, {
      categoryId: studentCategoryId,
      branchId: branchAId,
      titleEn: 'Retention record',
    });
    const { createRetentionPolicy } = await import('@/lib/documents/retention');
    const { assignRetention, approveDisposal, disposeDocument } =
      await import('@/lib/documents/documents');
    const policy = await createRetentionPolicy(adminContext, {
      code: 'SEVEN_YEARS',
      nameEn: 'Seven years',
      nameAr: 'سبع سنوات',
      retentionMonths: 84,
      reviewMonths: 12,
      disposalRequiresApproval: true,
    });
    const assigned = await assignRetention(adminContext, created.id, {
      policyId: policy.id,
      retentionStartDate: '2026-01-01',
      reviewDate: '2027-01-01',
      legalHold: true,
    });
    expect(assigned.legalHold).toBe(true);
    await expect(
      approveDisposal(adminContext, created.id, 'Retention expired'),
    ).rejects.toMatchObject({
      status: 409,
    });
    const released = await assignRetention(adminContext, created.id, {
      policyId: policy.id,
      legalHold: false,
    });
    expect(released.legalHold).toBe(false);
    await approveDisposal(adminContext, created.id, 'Retention expired');
    const disposed = await disposeDocument(adminContext, created.id, 'Approved disposal');
    expect(disposed.disposedAt).toBeTruthy();
    expect(disposed.status).toBe('CANCELLED');
    const versions = await prisma.documentVersion.findMany({ where: { documentId: created.id } });
    expect(versions).toHaveLength(1);
    const attachment = await prisma.attachment.findFirst({
      where: { id: versions[0]!.attachmentId },
    });
    const { uploadExists } = await import('@/lib/storage');
    await expect(uploadExists(attachment!.storagePath)).resolves.toBe(false);
    const { restoreArchivedDocument, scanDocumentIntegrity } =
      await import('@/lib/documents/documents');
    await expect(restoreArchivedDocument(adminContext, created.id)).rejects.toMatchObject({
      status: 409,
    });
    const integrity = await scanDocumentIntegrity(adminContext);
    expect(integrity.missing.some((item) => item.documentId === created.id)).toBe(false);
  });

  it('detects missing files during an integrity scan', async () => {
    const created = await createDocument(adminContext, {
      categoryId: studentCategoryId,
      branchId: branchAId,
      titleEn: 'Integrity record',
    });
    const version = await prisma.documentVersion.findFirst({ where: { documentId: created.id } });
    const attachment = await prisma.attachment.findFirst({
      where: { id: version!.attachmentId },
    });
    const { deleteUpload } = await import('@/lib/storage');
    await deleteUpload(attachment!.storagePath);
    const { scanDocumentIntegrity } = await import('@/lib/documents/documents');
    const result = await scanDocumentIntegrity(adminContext);
    expect(result.missing.some((item) => item.documentId === created.id)).toBe(true);
  });

  it('serializes concurrent registrations without duplicate references', async () => {
    const [first, second] = await Promise.all([
      createDocument(adminContext, {
        categoryId: studentCategoryId,
        branchId: branchAId,
        titleEn: 'Concurrent one',
      }),
      createDocument(adminContext, {
        categoryId: studentCategoryId,
        branchId: branchAId,
        titleEn: 'Concurrent two',
      }),
    ]);
    expect(first.reference).not.toBe(second.reference);
    const count = await prisma.document.count({
      where: { organizationId, reference: { in: [first.reference, second.reference] } },
    });
    expect(count).toBe(2);
  });

  it('denies category administration, exports, and confidential downloads without explicit permissions', async () => {
    const { createDocumentCategory, listDocumentCategories } =
      await import('@/lib/documents/categories');
    const { exportDocumentRegisterCsv, getDocumentFile } =
      await import('@/lib/documents/documents');
    await expect(
      createDocumentCategory(restrictedContext, {
        code: 'UNAUTHORIZED',
        nameEn: 'Unauthorized',
        nameAr: 'غير مصرح',
      }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(listDocumentCategories(restrictedContext)).rejects.toMatchObject({ status: 403 });
    await expect(exportDocumentRegisterCsv(restrictedContext)).rejects.toMatchObject({
      status: 403,
    });

    const restricted = await createDocument(adminContext, {
      categoryId: restrictedCategoryId,
      branchId: branchAId,
      confidentiality: 'HIGHLY_CONFIDENTIAL',
      titleEn: 'Highly confidential record',
    });
    await expect(
      getDocumentFile(restrictedContext, restricted.id, { action: 'download' }),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('keeps document metadata, versions, and files in a local backup', async () => {
    const { execFileSync } = await import('node:child_process');
    const fsp = await import('node:fs/promises');
    const path = await import('node:path');
    const Database = (await import('better-sqlite3')).default;
    const created = await createDocument(adminContext, {
      categoryId: studentCategoryId,
      branchId: branchAId,
      titleEn: 'Backup record',
    });
    const backupRoot = process.env.BACKUP_DIR as string;
    execFileSync(process.execPath, ['scripts/backup.mjs'], {
      cwd: process.cwd(),
      env: { ...process.env, BACKUP_DIR: backupRoot },
      stdio: 'pipe',
    });
    const backups = (await fsp.readdir(backupRoot, { withFileTypes: true }))
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name);
    const latest = backups.sort().at(-1);
    expect(latest).toBeTruthy();
    const backupDir = path.join(backupRoot, latest!);
    const manifest = JSON.parse(
      await fsp.readFile(path.join(backupDir, 'manifest.json'), 'utf8'),
    ) as { uploadFiles: number };
    expect(manifest.uploadFiles).toBeGreaterThan(0);
    const db = new Database(path.join(backupDir, 'school.db'), { readonly: true });
    const row = db.prepare('SELECT reference FROM documents WHERE id = ?').get(created.id) as
      { reference: string } | undefined;
    const versionCount = db
      .prepare('SELECT COUNT(*) AS count FROM document_versions WHERE document_id = ?')
      .get(created.id) as { count: number };
    db.close();
    expect(row?.reference).toBe(created.reference);
    expect(versionCount.count).toBe(1);
    const version = await prisma.documentVersion.findFirst({ where: { documentId: created.id } });
    const attachment = await prisma.attachment.findFirst({ where: { id: version!.attachmentId } });
    const backupFile = path.join(backupDir, 'uploads', ...attachment!.storagePath.split('/'));
    await expect(fsp.stat(backupFile)).resolves.toBeTruthy();
  });

  it('neutralizes spreadsheet formulas in the CSV register export', async () => {
    await createDocument(adminContext, {
      categoryId: studentCategoryId,
      branchId: branchAId,
      titleEn: "=cmd|' /C calc'!A0",
      titleAr: '@SUM(1+1)',
    });
    const { exportDocumentRegisterCsv } = await import('@/lib/documents/documents');
    const csv = await exportDocumentRegisterCsv(adminContext);
    expect(csv).toContain('"\'=cmd');
    expect(csv).toContain('"\'@SUM');
  });
});
