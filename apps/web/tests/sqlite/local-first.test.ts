// @vitest-environment node
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '@/src/generated/prisma/client';
import { authHeaders, loginUser } from '../security/helpers';
import { applyAllMigrations } from './apply-migrations';

let tempDir: string;
let prisma: PrismaClient;
let organizationAId: string;
let organizationBId: string;
let branchAId: string;
let branchBId: string;
let primaryStageAId: string;
let secondaryStageAId: string;
let primaryStageBId: string;

const suffix = Math.random().toString(36).slice(2, 10);

beforeAll(async () => {
  tempDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'sms-local-first-'));
  const databasePath = path.join(tempDir, 'school.db');
  process.env.DATABASE_URL = `file:${databasePath}`;
  process.env.UPLOAD_DIR = path.join(tempDir, 'uploads');
  process.env.BACKUP_DIR = path.join(tempDir, 'backups');
  process.env.BACKUP_RETENTION_DAYS = '14';

  applyAllMigrations(databasePath);

  vi.resetModules();
  ({ prisma } = await import('@/lib/db'));

  await prisma.currency.create({
    data: { code: 'USD', nameEn: 'US Dollar', nameAr: 'دولار أمريكي', minorUnits: 2 },
  });
  const organizationA = await prisma.organization.create({
    data: {
      slug: `org-a-${suffix}`,
      nameEn: 'Organization A',
      nameAr: 'المؤسسة أ',
      baseCurrencyCode: 'USD',
    },
  });
  const organizationB = await prisma.organization.create({
    data: {
      slug: `org-b-${suffix}`,
      nameEn: 'Organization B',
      nameAr: 'المؤسسة ب',
      baseCurrencyCode: 'USD',
    },
  });
  organizationAId = organizationA.id;
  organizationBId = organizationB.id;

  const primaryStageA = await prisma.educationalStage.create({
    data: {
      organizationId: organizationAId,
      code: 'primary',
      nameEn: 'Primary',
      nameAr: 'الابتدائي',
      displayOrder: 1,
    },
  });
  const secondaryStageA = await prisma.educationalStage.create({
    data: {
      organizationId: organizationAId,
      code: 'secondary',
      nameEn: 'Secondary',
      nameAr: 'الثانوي',
      displayOrder: 3,
    },
  });
  const primaryStageB = await prisma.educationalStage.create({
    data: {
      organizationId: organizationBId,
      code: 'primary',
      nameEn: 'Primary',
      nameAr: 'الابتدائي',
      displayOrder: 1,
    },
  });
  primaryStageAId = primaryStageA.id;
  secondaryStageAId = secondaryStageA.id;
  primaryStageBId = primaryStageB.id;

  const branchA = await prisma.branch.create({
    data: {
      organizationId: organizationAId,
      code: `BR-${suffix}`,
      nameEn: 'Main Branch',
      nameAr: 'الفرع الرئيسي',
    },
  });
  await prisma.branchStage.createMany({
    data: [
      { organizationId: organizationAId, branchId: branchA.id, stageId: primaryStageAId },
      { organizationId: organizationAId, branchId: branchA.id, stageId: secondaryStageAId },
    ],
  });
  const branchB = await prisma.branch.create({
    data: {
      organizationId: organizationBId,
      code: `BR-${suffix}`,
      nameEn: 'Main Branch',
      nameAr: 'الفرع الرئيسي',
    },
  });
  branchAId = branchA.id;
  branchBId = branchB.id;

  const { hashPassword } = await import('@/lib/security/password');
  const permissions = await prisma.permission.findMany();
  const adminRole = await prisma.role.create({
    data: {
      organizationId: organizationAId,
      code: 'administrator',
      nameEn: 'Administrator',
      nameAr: 'مدير',
      isSystem: true,
    },
  });
  await prisma.rolePermission.createMany({
    data: permissions.map((permission) => ({
      roleId: adminRole.id,
      permissionId: permission.id,
    })),
  });
  const routeAdmin = await prisma.user.create({
    data: {
      organizationId: organizationAId,
      email: 'route-admin@example.test',
      nameEn: 'Route Admin',
      passwordHash: await hashPassword('RoutePassword123!'),
      allBranches: true,
    },
  });
  await prisma.userRole.create({
    data: { organizationId: organizationAId, userId: routeAdmin.id, roleId: adminRole.id },
  });
  await prisma.userBranchAccess.create({
    data: { organizationId: organizationAId, userId: routeAdmin.id, branchId: branchAId },
  });
});

afterAll(async () => {
  if (prisma) {
    await prisma.$disconnect();
  }
  if (tempDir) {
    await fsp.rm(tempDir, { recursive: true, force: true });
  }
});

describe('SQLite local-first database', () => {
  it('enforces foreign keys', async () => {
    await expect(
      prisma.branch.create({
        data: {
          organizationId: '00000000-0000-4000-8000-000000000000',
          code: 'BAD',
          nameEn: 'Bad',
          nameAr: 'سيئ',
        },
      }),
    ).rejects.toMatchObject({ code: 'P2003' });
  });

  it('allows the same branch code in different organizations but rejects duplicates within one', async () => {
    expect(branchAId).not.toBe(branchBId);
    await expect(
      prisma.branch.create({
        data: {
          organizationId: organizationAId,
          code: `BR-${suffix}`,
          nameEn: 'Duplicate',
          nameAr: 'مكرر',
        },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('enforces configured check constraints', async () => {
    await expect(
      prisma.currency.create({
        data: { code: 'usd', nameEn: 'Lowercase', nameAr: 'أحرف صغيرة', minorUnits: 2 },
      }),
    ).rejects.toThrow();

    await expect(
      prisma.branchStage.create({
        data: {
          organizationId: organizationAId,
          branchId: branchAId,
          stageId: primaryStageBId,
        },
      }),
    ).rejects.toThrow();

    await expect(
      prisma.organization.create({
        data: {
          slug: `bad-precision-${suffix}`,
          nameEn: 'Bad precision',
          nameAr: 'دقة غير صحيحة',
          baseCurrencyCode: 'USD',
          currencyPrecision: 9,
        },
      }),
    ).rejects.toThrow();
  });

  it('scopes academic years per organization', async () => {
    const year = {
      name: `2026-2027-${suffix}`,
      startsOn: new Date('2026-08-01T00:00:00.000Z'),
      endsOn: new Date('2027-06-30T00:00:00.000Z'),
    };
    await prisma.academicYear.create({
      data: { ...year, organizationId: organizationAId, isActive: true },
    });
    await prisma.academicYear.create({
      data: { ...year, organizationId: organizationBId },
    });
    await expect(
      prisma.academicYear.create({
        data: { ...year, organizationId: organizationAId },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('does not read or mutate a branch through another organization scope', async () => {
    const crossTenantRead = await prisma.branch.findFirst({
      where: { organizationId: organizationBId, id: branchAId },
    });
    expect(crossTenantRead).toBeNull();

    const crossTenantWrite = await prisma.branch.updateMany({
      where: { organizationId: organizationBId, id: branchAId },
      data: { nameEn: 'Cross-tenant mutation' },
    });
    expect(crossTenantWrite.count).toBe(0);
  });

  it('stores and retrieves a local attachment with an audit event', async () => {
    const { createAttachment, getAttachment } = await import('@/lib/attachments');
    const file = new File(['local attachment test'], 'note.txt', { type: 'text/plain' });

    await expect(
      createAttachment({
        organizationId: organizationAId,
        branchId: branchBId,
        file: new File(['wrong branch'], 'wrong.txt', { type: 'text/plain' }),
      }),
    ).rejects.toMatchObject({ code: 'invalid-scope' });

    const attachment = await createAttachment({
      organizationId: organizationAId,
      branchId: branchAId,
      file,
    });

    expect(attachment.originalName).toBe('note.txt');
    expect(attachment.sizeBytes).toBeGreaterThan(0);
    expect(attachment.sha256).toMatch(/^[a-f0-9]{64}$/);

    const audit = await prisma.auditLog.findFirst({
      where: { entityId: attachment.id, action: 'attachment.created' },
    });
    expect(audit).not.toBeNull();
    expect(audit?.organizationId).toBe(organizationAId);
    expect(audit?.branchId).toBe(branchAId);

    const result = await getAttachment(attachment.id, {
      organizationId: organizationAId,
      branchId: branchAId,
    });
    expect(result.bytes.toString('utf8')).toBe('local attachment test');

    await expect(
      getAttachment(attachment.id, { organizationId: organizationAId, branchId: branchBId }),
    ).rejects.toMatchObject({ code: 'not-found' });
    await expect(
      getAttachment(attachment.id, { organizationId: organizationBId }),
    ).rejects.toMatchObject({ code: 'not-found' });
  });

  it('exposes authenticated upload and retrieval through route handlers', async () => {
    const { POST } = await import('@/app/api/v1/attachments/route');
    const { GET } = await import('@/app/api/v1/attachments/[id]/route');
    const session = await loginUser('route-admin@example.test', 'RoutePassword123!');
    const form = new FormData();
    form.set('organizationId', organizationBId);
    form.set('branchId', branchAId);
    form.set('file', new File(['route test'], 'route.txt', { type: 'text/plain' }));

    const createdResponse = await POST(
      new Request('http://localhost/api/v1/attachments', {
        method: 'POST',
        headers: authHeaders(session.session.token, session.session.csrfToken),
        body: form,
      }),
    );
    expect(createdResponse.status).toBe(201);
    const created = (await createdResponse.json()) as { id: string; organizationId: string };
    expect(created.organizationId).toBe(organizationAId);

    const getResponse = await GET(
      new Request(
        `http://localhost/api/v1/attachments/${created.id}?organizationId=${organizationBId}&branchId=${branchAId}`,
        { headers: authHeaders(session.session.token) },
      ),
      { params: Promise.resolve({ id: created.id }) },
    );
    expect(getResponse.status).toBe(200);
    expect(await getResponse.text()).toBe('route test');
  });

  it('rejects an oversized upload before parsing the body', async () => {
    const { POST } = await import('@/app/api/v1/attachments/route');
    const session = await loginUser('route-admin@example.test', 'RoutePassword123!');
    const response = await POST(
      new Request('http://localhost/api/v1/attachments', {
        method: 'POST',
        headers: {
          ...authHeaders(session.session.token, session.session.csrfToken),
          'content-length': String(20 * 1024 * 1024),
        },
      }),
    );
    expect(response.status).toBe(413);
  });

  it('reports readiness only after the schema exists', async () => {
    const { pingDatabase } = await import('@/lib/db');
    await expect(pingDatabase()).resolves.toBeUndefined();
  });

  it('creates and verifies a consistent backup', async () => {
    const { execFileSync } = await import('node:child_process');
    const backupRoot = process.env.BACKUP_DIR as string;
    execFileSync(process.execPath, ['scripts/backup.mjs'], {
      cwd: process.cwd(),
      env: { ...process.env, BACKUP_DIR: backupRoot },
      stdio: 'pipe',
    });

    const backups = (await fsp.readdir(backupRoot, { withFileTypes: true }))
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name);
    expect(backups.length).toBe(1);
    const backupName = backups[0];
    if (!backupName) {
      throw new Error('Backup directory was not created');
    }

    const manifest = JSON.parse(
      await fsp.readFile(path.join(backupRoot, backupName, 'manifest.json'), 'utf8'),
    ) as { databaseSha256: string; uploadFiles: number };
    expect(manifest.databaseSha256).toMatch(/^[a-f0-9]{64}$/);
    expect(manifest.uploadFiles).toBeGreaterThanOrEqual(2);

    const backupDatabase = path.join(backupRoot, backupName, 'school.db');
    expect(fs.existsSync(`${backupDatabase}-wal`)).toBe(false);
    expect(fs.existsSync(`${backupDatabase}-shm`)).toBe(false);
    const backupDb = new Database(backupDatabase, { readonly: true });
    expect(backupDb.pragma('integrity_check', { simple: true })).toBe('ok');
    const auditCount = backupDb.prepare('SELECT COUNT(*) AS count FROM audit_logs').get() as {
      count: number;
    };
    expect(auditCount.count).toBeGreaterThan(0);
    backupDb.close();

    execFileSync(
      process.execPath,
      ['scripts/backup.mjs', '--verify', path.join(backupRoot, backupName)],
      {
        cwd: process.cwd(),
        env: { ...process.env, BACKUP_DIR: backupRoot },
        stdio: 'pipe',
      },
    );
  });
});
