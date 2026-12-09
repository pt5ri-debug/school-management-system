// @vitest-environment node
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import Database from 'better-sqlite3';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PrismaClient } from '@/src/generated/prisma/client';
import type { AuthContext } from '@/lib/security/session';
import { ensureSecurityPermissions } from '@/lib/security/permissions';
import { recordAuditEvent } from '@/lib/audit';
import { resolveBackupDir, resolveUploadDir } from '@/lib/paths';
import { saveUpload } from '@/lib/storage';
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
let concurrencyOrganizationId: string;
let concurrencyBranchId: string;
let adminContext: AuthContext;
let branchContext: AuthContext;
let dashboardOnlyContext: AuthContext;

async function contextFor(email: string): Promise<AuthContext> {
  const session = await loginUser(email);
  const { getSessionFromRequest } = await import('@/lib/security/session');
  const context = await getSessionFromRequest(
    new Request(`${TEST_ORIGIN}/admin/monitoring`, {
      headers: authHeaders(session.session.token, session.session.csrfToken),
    }),
  );
  if (!context) throw new Error('Session context was not created');
  return context;
}

beforeAll(async () => {
  database = await createTestDatabase('monitoring');
  prisma = database.prisma;
  const organization = await createOrganization(prisma, 'monitoring-test', 'MAIN');
  organizationId = organization.organizationId;
  branchAId = organization.branchId;
  const branchB = await prisma.branch.create({
    data: { organizationId, code: 'SECOND', nameEn: 'Second branch', nameAr: 'الفرع الثاني' },
  });
  branchBId = branchB.id;
  const concurrencyOrganization = await createOrganization(
    prisma,
    'monitoring-concurrency',
    'MAIN',
  );
  concurrencyOrganizationId = concurrencyOrganization.organizationId;
  concurrencyBranchId = concurrencyOrganization.branchId;
  await fs.mkdir(resolveUploadDir(), { recursive: true });
  await fs.mkdir(resolveBackupDir(), { recursive: true });
  await ensureSecurityPermissions(prisma);
  const allPermissions = await prisma.permission.findMany({ select: { code: true } });
  const adminRole = await createRole(
    prisma,
    organizationId,
    'administrator',
    allPermissions.map((permission) => permission.code),
  );
  await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: 'monitoring-admin@example.test',
    roleId: adminRole.id,
    allBranches: true,
  });
  adminContext = await contextFor('monitoring-admin@example.test');

  const branchRole = await createRole(prisma, organizationId, 'monitoring-branch', [
    'monitoring.audit.view',
    'monitoring.security.view',
    'monitoring.alerts.view',
    'monitoring.alerts.manage',
  ]);
  await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: 'monitoring-branch@example.test',
    roleId: branchRole.id,
  });
  branchContext = await contextFor('monitoring-branch@example.test');

  const dashboardOnlyRole = await createRole(prisma, organizationId, 'monitoring-dashboard-only', [
    'monitoring.dashboard.view',
  ]);
  await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: 'monitoring-dashboard@example.test',
    roleId: dashboardOnlyRole.id,
  });
  dashboardOnlyContext = await contextFor('monitoring-dashboard@example.test');
});

afterAll(async () => {
  await database.close();
});

describe('audit integrity and search', () => {
  it('writes integrity hashes and verifies a clean audit segment', async () => {
    await recordAuditEvent(prisma, {
      organizationId,
      branchId: branchAId,
      actorType: 'user',
      actorId: adminContext.user.id,
      action: 'monitoring.test_event',
      entityType: 'test',
      entityId: 'one',
      details: { value: 1 },
    });
    const row = await prisma.auditLog.findFirst({
      where: { organizationId, action: 'monitoring.test_event' },
      orderBy: { createdAt: 'desc' },
    });
    expect(row?.eventHash).toMatch(/^[a-f0-9]{64}$/);
    const { verifyAuditIntegrity } = await import('@/lib/monitoring/audit');
    const result = await verifyAuditIntegrity(adminContext);
    expect(result.status).toBe('HEALTHY');
    expect(result.brokenRows).toBe(0);
    expect(result.verifiedRows).toBeGreaterThan(0);
  });

  it('detects a tampered audit record', async () => {
    const previous = await prisma.auditLog.findFirst({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
    });
    await prisma.auditLog.create({
      data: {
        organizationId,
        branchId: branchAId,
        actorType: 'system',
        action: 'monitoring.tampered_event',
        entityType: 'test',
        entityId: 'tampered',
        details: JSON.stringify({ tampered: true }),
        severity: 'INFO',
        outcome: 'SUCCESS',
        eventHash: '0'.repeat(64),
        previousHash: previous?.eventHash ?? null,
      },
    });
    const { verifyAuditIntegrity } = await import('@/lib/monitoring/audit');
    const result = await verifyAuditIntegrity(adminContext);
    expect(result.status).toBe('CRITICAL');
    expect(result.brokenRows).toBeGreaterThan(0);
  });

  it('preserves the audit chain under concurrent inserts', async () => {
    await Promise.all(
      Array.from({ length: 20 }, (_, index) =>
        recordAuditEvent(prisma, {
          organizationId: concurrencyOrganizationId,
          branchId: concurrencyBranchId,
          actorType: 'system',
          action: 'monitoring.concurrent_event',
          entityType: 'test',
          entityId: String(index),
          details: { index },
        }),
      ),
    );
    const rows = await prisma.auditLog.findMany({
      where: { organizationId: concurrencyOrganizationId },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    expect(rows).toHaveLength(20);
    expect(rows.every((row) => /^[a-f0-9]{64}$/.test(row.eventHash ?? ''))).toBe(true);
    const byPrevious = new Map(rows.map((row) => [row.previousHash, row]));
    const visited = new Set<string>();
    let current = rows.find((row) => row.previousHash === null);
    while (current) {
      expect(visited.has(current.id)).toBe(false);
      visited.add(current.id);
      current = byPrevious.get(current.eventHash ?? '');
    }
    expect(visited.size).toBe(20);
  });

  it('filters audit records and enforces branch scope', async () => {
    await recordAuditEvent(prisma, {
      organizationId,
      branchId: branchBId,
      actorType: 'system',
      action: 'monitoring.branch_b_event',
      entityType: 'test',
      entityId: 'b',
    });
    const { listMonitoringAudit } = await import('@/lib/monitoring/audit');
    const branchRows = await listMonitoringAudit(branchContext, { pageSize: 100 });
    expect(branchRows.items.every((row) => row.branchId === branchAId)).toBe(true);
    expect(branchRows.items.some((row) => row.action === 'monitoring.branch_b_event')).toBe(false);
    const adminRows = await listMonitoringAudit(adminContext, {
      action: 'monitoring.branch_b_event',
      pageSize: 10,
    });
    expect(adminRows.items).toHaveLength(1);
  });
});

describe('health, database, storage, and backup monitoring', () => {
  it('builds a health snapshot with database and storage checks', async () => {
    const { getHealthSnapshot } = await import('@/lib/monitoring/health');
    const snapshot = await getHealthSnapshot(adminContext);
    expect(['HEALTHY', 'WARNING', 'CRITICAL', 'UNKNOWN']).toContain(snapshot.status);
    expect(snapshot.database.connected).toBe(true);
    expect(snapshot.components.map((component) => component.key)).toContain('database');
    expect(snapshot.components.find((component) => component.key === 'storage')?.status).toBe(
      'HEALTHY',
    );
  });

  it('runs a non-destructive database integrity check', async () => {
    const { runDatabaseIntegrityCheck } = await import('@/lib/monitoring/database');
    const result = await runDatabaseIntegrityCheck(adminContext);
    expect(result.status).toBe('HEALTHY');
    expect(result.quickCheck).toBe('ok');
    expect(result.integrityCheck).toBe('ok');
    expect(result.foreignKeyViolations).toBe(0);
  });

  it('detects missing and orphaned document files without deleting them', async () => {
    const stored = await saveUpload(
      new File(['monitoring attachment'], 'note.txt', { type: 'text/plain' }),
      { organizationId, branchId: branchAId },
    );
    await prisma.attachment.create({
      data: {
        organizationId,
        branchId: branchAId,
        originalName: stored.originalName,
        storedName: stored.storedName,
        mimeType: stored.mimeType,
        sizeBytes: stored.sizeBytes,
        sha256: stored.sha256,
        storagePath: stored.storagePath,
      },
    });
    const orphanPath = path.join(resolveUploadDir(), 'orphan.txt');
    await fs.writeFile(orphanPath, 'orphan');
    const { runStorageIntegrityCheck } = await import('@/lib/monitoring/storage');
    const withOrphan = await runStorageIntegrityCheck(adminContext);
    expect(withOrphan.orphanCount).toBeGreaterThan(0);
    expect(withOrphan.status).toBe('WARNING');

    await fs.rm(path.join(resolveUploadDir(), ...stored.storagePath.split('/')));
    const withMissing = await runStorageIntegrityCheck(adminContext);
    expect(withMissing.missingCount).toBeGreaterThan(0);
    expect(withMissing.status).toBe('CRITICAL');
    await expect(fs.access(orphanPath)).resolves.toBeUndefined();
  });

  it('verifies the latest backup without restoring it', async () => {
    const backupRoot = resolveBackupDir();
    const backupId = '20261212-000000';
    const backupPath = path.join(backupRoot, backupId);
    const uploadsPath = path.join(backupPath, 'uploads');
    await fs.mkdir(uploadsPath, { recursive: true });
    const backupDatabase = path.join(backupPath, 'school.db');
    const source = new Database(database.databasePath, { fileMustExist: true });
    try {
      await source.backup(backupDatabase);
    } finally {
      source.close();
    }
    await fs.writeFile(path.join(uploadsPath, 'document.txt'), 'backup document');
    const databaseBytes = (await fs.stat(backupDatabase)).size;
    const hash = crypto
      .createHash('sha256')
      .update(await fs.readFile(backupDatabase))
      .digest('hex');
    await fs.writeFile(
      path.join(backupPath, 'manifest.json'),
      JSON.stringify({
        formatVersion: 1,
        createdAt: new Date().toISOString(),
        databaseFile: 'school.db',
        databaseBytes,
        databaseSha256: hash,
        uploadFiles: 1,
        uploadBytes: 'backup document'.length,
        retentionDays: 14,
      }),
    );
    const { getBackupHealth, verifyLatestBackup } = await import('@/lib/monitoring/backups');
    const health = await getBackupHealth(adminContext);
    expect(health.latestBackupId).toBe(backupId);
    expect(health.databaseIncluded).toBe(true);
    expect(health.documentsIncluded).toBe(true);
    const verified = await verifyLatestBackup(adminContext);
    expect(verified.status).toBe('HEALTHY');
    const status = JSON.parse(await fs.readFile(path.join(backupRoot, 'status.json'), 'utf8'));
    expect(status.lastVerificationStatus).toBe('HEALTHY');
  });
});

describe('errors, performance, alerts, maintenance, and diagnostics', () => {
  it('sanitizes error messages and writes local log files', async () => {
    const { logApplicationError, listApplicationErrors } = await import('@/lib/monitoring/errors');
    await logApplicationError({
      organizationId,
      branchId: branchAId,
      severity: 'ERROR',
      component: 'test',
      category: 'test',
      message: 'password=supersecret token=abcdef C:\\Users\\school\\private.db failed',
      correlationId: 'corr-test-1',
    });
    const result = await listApplicationErrors(adminContext, { pageSize: 10 });
    const row = result.items.find((item) => item.correlationId === 'corr-test-1');
    expect(row?.message).toContain('[redacted]');
    expect(row?.message).not.toContain('supersecret');
    expect(row?.message).not.toContain('C:\\Users');
    const logFile = path.join(process.env.LOG_DIR ?? '', 'application-errors.jsonl');
    const content = await fs.readFile(logFile, 'utf8');
    expect(content).toContain('corr-test-1');
    expect(content).not.toContain('supersecret');
  });

  it('records aggregate performance metrics', async () => {
    const { recordPerformanceMetric, getPerformanceMetrics } =
      await import('@/lib/monitoring/performance');
    await recordPerformanceMetric({
      context: adminContext,
      metric: 'http.request',
      operation: 'test',
      durationMs: 20,
      success: true,
      slowThresholdMs: 10,
    });
    await recordPerformanceMetric({
      context: adminContext,
      metric: 'http.request',
      operation: 'test',
      durationMs: 30,
      success: false,
      slowThresholdMs: 10,
    });
    const metrics = await getPerformanceMetrics(adminContext, { hours: 1, metric: 'http.request' });
    const aggregate = metrics.aggregates.find((item) => item.operation === 'test');
    expect(aggregate?.count).toBe(2);
    expect(aggregate?.errorCount).toBe(1);
    expect(aggregate?.slowCount).toBe(2);
  });

  it('deduplicates alerts and enforces the alert lifecycle', async () => {
    const { raiseOperationalAlert, listAlerts, acknowledgeAlert, changeAlertStatus } =
      await import('@/lib/monitoring/alerts');
    const input = {
      organizationId,
      branchId: branchAId,
      category: 'test',
      severity: 'WARNING' as const,
      component: 'test',
      dedupeKey: 'test:dedupe',
      titleEn: 'Test alert',
      titleAr: 'تنبيه اختبار',
      descriptionEn: 'Test description',
      descriptionAr: 'وصف الاختبار',
    };
    await raiseOperationalAlert(input);
    await raiseOperationalAlert(input);
    const alerts = await listAlerts(adminContext, { status: 'OPEN' });
    const alert = alerts.find((item) => item.dedupeKey === 'test:dedupe');
    expect(alert?.occurrenceCount).toBe(2);
    if (!alert) throw new Error('Alert was not created');
    await acknowledgeAlert(adminContext, alert.id);
    await changeAlertStatus(adminContext, alert.id, 'IN_PROGRESS');
    await expect(changeAlertStatus(adminContext, alert.id, 'RESOLVED')).rejects.toMatchObject({
      status: 400,
    });
    await changeAlertStatus(adminContext, alert.id, 'RESOLVED', 'Fixed in test');
    const closed = await changeAlertStatus(adminContext, alert.id, 'CLOSED');
    expect(closed.status).toBe('CLOSED');
  });

  it('prevents branch users from managing another branch alert', async () => {
    const { acknowledgeAlert } = await import('@/lib/monitoring/alerts');
    const alert = await prisma.operationalAlert.create({
      data: {
        organizationId,
        branchId: branchBId,
        category: 'test',
        severity: 'WARNING',
        status: 'OPEN',
        titleEn: 'Branch B alert',
        titleAr: 'تنبيه الفرع ب',
        descriptionEn: 'Branch B',
        descriptionAr: 'الفرع ب',
        component: 'test',
        dedupeKey: 'test:branch-b',
      },
    });
    await expect(acknowledgeAlert(branchContext, alert.id)).rejects.toMatchObject({ status: 403 });
  });

  it('enforces maintenance mode for protected writes but keeps monitoring available', async () => {
    const { enableMaintenance, disableMaintenance } = await import('@/lib/monitoring/maintenance');
    const { requirePermission } = await import('@/lib/security/authorization');
    const session = await loginUser('monitoring-admin@example.test');
    const headers = {
      origin: TEST_ORIGIN,
      ...authHeaders(session.session.token, session.session.csrfToken),
    };
    const enabled = await enableMaintenance(adminContext, { reason: 'Test maintenance' });
    expect(enabled.status).toBe('ACTIVE');
    await expect(
      requirePermission(
        new Request(`${TEST_ORIGIN}/api/v1/admin/finance/invoices`, { method: 'POST', headers }),
        'finance.invoice.view',
      ),
    ).rejects.toMatchObject({ status: 503, code: 'maintenance_mode' });
    await expect(
      requirePermission(
        new Request(`${TEST_ORIGIN}/api/v1/admin/monitoring/maintenance`, {
          method: 'POST',
          headers,
        }),
        'monitoring.health.view',
      ),
    ).resolves.toBeTruthy();
    await disableMaintenance(adminContext, 'Test complete');
    await expect(
      requirePermission(
        new Request(`${TEST_ORIGIN}/api/v1/admin/finance/invoices`, { method: 'POST', headers }),
        'finance.invoice.view',
      ),
    ).resolves.toBeTruthy();
  });

  it('builds a sanitized diagnostic package', async () => {
    const { buildDiagnosticPackage } = await import('@/lib/monitoring/diagnostics');
    const pkg = await buildDiagnosticPackage(adminContext);
    expect(pkg.formatVersion).toBe(1);
    expect(pkg.application.service).toBe('school-management-system');
    const serialized = JSON.stringify(pkg);
    expect(serialized).not.toContain('supersecret');
    expect(pkg.recentErrors.every((error) => !error.message.includes('supersecret'))).toBe(true);
    expect(pkg.limitations.length).toBeGreaterThan(0);
  });

  it('restricts organization-wide monitoring to all-branch access', async () => {
    const { getHealthSnapshot, getMonitoringDashboard } = await import('@/lib/monitoring/health');
    await expect(getHealthSnapshot(branchContext)).rejects.toMatchObject({ status: 403 });
    await expect(getMonitoringDashboard(dashboardOnlyContext)).rejects.toMatchObject({
      status: 403,
    });
  });
});

describe('monitoring route and readiness protection', () => {
  it('returns dashboard data for an authorized administrator', async () => {
    const session = await loginUser('monitoring-admin@example.test');
    const { GET } = await import('@/app/api/v1/admin/monitoring/[...path]/route');
    const response = await GET(
      new Request(`${TEST_ORIGIN}/api/v1/admin/monitoring/dashboard`, {
        headers: authHeaders(session.session.token, session.session.csrfToken),
      }),
      { params: Promise.resolve({ path: ['dashboard'] }) },
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as { health?: { status?: string } };
    expect(body.health?.status).toBeTruthy();
  });

  it('rejects unauthenticated readiness diagnostics', async () => {
    const { GET } = await import('@/app/api/health/ready/route');
    const response = await GET(new Request('http://school.local/api/health/ready'));
    expect(response.status).toBe(401);
  });

  it('rejects maintenance changes without a CSRF token', async () => {
    const session = await loginUser('monitoring-admin@example.test');
    const { POST } = await import('@/app/api/v1/admin/monitoring/[...path]/route');
    const headers = new Headers(authHeaders(session.session.token, session.session.csrfToken));
    const response = await POST(
      new Request(`${TEST_ORIGIN}/api/v1/admin/monitoring/maintenance/enable`, {
        method: 'POST',
        headers: {
          origin: TEST_ORIGIN,
          'content-type': 'application/json',
          cookie: headers.get('cookie') ?? '',
        },
        body: JSON.stringify({ reason: 'No CSRF' }),
      }),
      { params: Promise.resolve({ path: ['maintenance', 'enable'] }) },
    );
    expect(response.status).toBe(403);
  });
});
