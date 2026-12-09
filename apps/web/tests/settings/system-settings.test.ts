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
  jsonRequest,
  loginUser,
  type TestDatabase,
} from '../security/helpers';

let database: TestDatabase;
let prisma: PrismaClient;
let organizationId: string;
let branchAId: string;
let branchBId: string;
let adminContext: AuthContext;
let branchContext: AuthContext;
let restrictedContext: AuthContext;

async function contextFor(email: string): Promise<AuthContext> {
  const session = await loginUser(email);
  const { getSessionFromRequest } = await import('@/lib/security/session');
  const context = await getSessionFromRequest(
    new Request(`${TEST_ORIGIN}/admin/settings`, {
      headers: authHeaders(session.session.token, session.session.csrfToken),
    }),
  );
  if (!context) throw new Error('Session context was not created');
  return context;
}

beforeAll(async () => {
  database = await createTestDatabase('system-settings');
  prisma = database.prisma;
  const organization = await createOrganization(prisma, 'settings-test', 'MAIN');
  organizationId = organization.organizationId;
  branchAId = organization.branchId;
  const branchB = await prisma.branch.create({
    data: { organizationId, code: 'SECOND', nameEn: 'Second branch', nameAr: 'الفرع الثاني' },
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
  await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: 'settings-admin@example.test',
    roleId: adminRole.id,
    allBranches: true,
  });
  adminContext = await contextFor('settings-admin@example.test');

  const branchRole = await createRole(prisma, organizationId, 'settings-branch', [
    'settings.dashboard.view',
    'settings.organization.view',
    'settings.branch.view',
    'settings.branch.edit',
    'settings.numbering.view',
    'settings.numbering.manage',
    'settings.history.view',
    'settings.reference.manage',
    'settings.translation.manage',
    'settings.import',
  ]);
  await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: 'settings-branch@example.test',
    roleId: branchRole.id,
  });
  branchContext = await contextFor('settings-branch@example.test');

  const restrictedRole = await createRole(prisma, organizationId, 'settings-restricted', [
    'settings.dashboard.view',
  ]);
  await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: 'settings-restricted@example.test',
    roleId: restrictedRole.id,
  });
  restrictedContext = await contextFor('settings-restricted@example.test');
});

afterAll(async () => {
  await database.close();
});

describe('organization and branch settings', () => {
  it('updates organization settings and records history', async () => {
    const { getOrganizationSettings, updateOrganizationProfile } =
      await import('@/lib/settings/organization');
    const before = await getOrganizationSettings(adminContext);
    expect(before.nameEn).toBe('Organization settings-test');
    const updated = await updateOrganizationProfile(adminContext, {
      nameEn: 'Updated school',
      nameAr: 'مدرسة محدثة',
      phone: '+966500000000',
    });
    expect(updated.nameEn).toBe('Updated school');
    const history = await prisma.configurationChange.findMany({
      where: { organizationId, key: 'organization.nameEn' },
      orderBy: { createdAt: 'desc' },
    });
    expect(history[0]?.previousValueJson).toContain('Organization settings-test');
    expect(history[0]?.newValueJson).toContain('Updated school');
  });

  it('restores a safe previous configuration value', async () => {
    const { listConfigurationHistory, restoreConfigurationChange } =
      await import('@/lib/settings/configuration');
    const { getOrganizationSettings } = await import('@/lib/settings/organization');
    const history = await listConfigurationHistory(adminContext, {
      key: 'organization.nameEn',
      pageSize: 5,
    });
    expect(history.items.length).toBeGreaterThan(0);
    await restoreConfigurationChange(adminContext, history.items[0]?.id ?? '', 'Test restore');
    const restored = await getOrganizationSettings(adminContext);
    expect(restored.nameEn).toBe('Organization settings-test');
  });

  it('rejects restoring a non-restorable key', async () => {
    const change = await prisma.configurationChange.create({
      data: {
        organization: { connect: { id: organizationId } },
        actor: { connect: { id: adminContext.user.id } },
        scope: 'ORGANIZATION',
        scopeId: organizationId,
        key: 'numbering.TEST',
        valueType: 'json',
        previousValueJson: '{}',
        newValueJson: '{}',
        outcome: 'APPLIED',
      },
    });
    const { restoreConfigurationChange } = await import('@/lib/settings/configuration');
    await expect(restoreConfigurationChange(adminContext, change.id, 'No')).rejects.toMatchObject({
      status: 409,
    });
  });

  it('enforces branch isolation on branch settings', async () => {
    const { listBranchSettings, updateBranchSettings } =
      await import('@/lib/settings/organization');
    const branches = await listBranchSettings(branchContext);
    expect(branches.map((branch) => branch.id)).toEqual([branchAId]);
    await expect(
      updateBranchSettings(branchContext, branchBId, { nameEn: 'Forbidden' }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      updateBranchSettings(branchContext, branchAId, {
        nameEn: 'Branch A renamed',
        workingDays: [0, 1, 2, 3, 4],
        opensAt: '07:30',
        closesAt: '14:30',
      }),
    ).resolves.toMatchObject({ nameEn: 'Branch A renamed' });
  });

  it('prevents organization edits without all-branch access', async () => {
    const { updateOrganizationProfile } = await import('@/lib/settings/organization');
    await expect(
      updateOrganizationProfile(branchContext, { nameEn: 'Forbidden organization edit' }),
    ).rejects.toMatchObject({ status: 403 });
  });
});

describe('numbering schemes', () => {
  it('creates a scheme, issues unique numbers, and keeps issuance history', async () => {
    const { allocateNumber, createNumberingScheme, listNumberingSchemes } =
      await import('@/lib/settings/numbering');
    await createNumberingScheme(adminContext, {
      code: 'STUDENT_TEST',
      nameEn: 'Student test number',
      nameAr: 'رقم اختبار الطالب',
      entityType: 'STUDENT',
      prefix: 'ST',
      separator: '-',
      minWidth: 5,
      resetPolicy: 'NEVER',
      isActive: true,
    });
    const schemes = await listNumberingSchemes(adminContext);
    expect(schemes.some((scheme) => scheme.code === 'STUDENT_TEST')).toBe(true);
    const results = await Promise.all(
      Array.from({ length: 20 }, () => allocateNumber(adminContext, 'STUDENT_TEST', {})),
    );
    expect(new Set(results.map((result) => result.reference)).size).toBe(20);
    expect(results.map((result) => result.sequenceValue).sort((a, b) => a - b)).toEqual(
      Array.from({ length: 20 }, (_, index) => index + 1),
    );
    expect(results[0]?.reference.startsWith('ST-')).toBe(true);
    const issuances = await prisma.numberingIssuance.count({
      where: {
        organizationId,
        schemeId: schemes.find((scheme) => scheme.code === 'STUDENT_TEST')?.id,
      },
    });
    expect(issuances).toBe(20);
  });

  it('rejects duplicate and immutable scheme changes', async () => {
    const { createNumberingScheme, updateNumberingScheme, listNumberingSchemes } =
      await import('@/lib/settings/numbering');
    await expect(
      createNumberingScheme(adminContext, {
        code: 'STUDENT_TEST',
        nameEn: 'Duplicate',
        nameAr: 'مكرر',
        entityType: 'STUDENT',
      }),
    ).rejects.toMatchObject({ status: 409 });
    const scheme = (await listNumberingSchemes(adminContext)).find(
      (item) => item.code === 'STUDENT_TEST',
    );
    expect(scheme).toBeTruthy();
    await expect(
      updateNumberingScheme(adminContext, scheme?.id ?? '', {
        code: 'STUDENT_CHANGED',
        nameEn: 'Changed',
        nameAr: 'متغير',
        entityType: 'STUDENT',
      }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('prevents branch-scoped numbering from crossing branches', async () => {
    const { createNumberingScheme } = await import('@/lib/settings/numbering');
    await expect(
      createNumberingScheme(branchContext, {
        branchId: branchBId,
        code: 'BRANCH_ONLY',
        nameEn: 'Branch only',
        nameAr: 'فرع فقط',
        entityType: 'DOCUMENT',
      }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      createNumberingScheme(branchContext, {
        code: 'ORG_ONLY',
        nameEn: 'Organization only',
        nameAr: 'مؤسسة فقط',
        entityType: 'DOCUMENT',
      }),
    ).rejects.toMatchObject({ status: 403 });
  });
});

describe('reference data, translations, and preferences', () => {
  it('creates reference categories and values and blocks duplicates', async () => {
    const { createReferenceCategory, createReferenceValue, listReferenceData } =
      await import('@/lib/settings/reference-data');
    const category = await createReferenceCategory(adminContext, {
      scope: 'ORGANIZATION',
      code: 'TEST_LOOKUP',
      nameEn: 'Test lookup',
      nameAr: 'قائمة اختبار',
    });
    await createReferenceValue(adminContext, {
      categoryId: category.id,
      code: 'VALUE_1',
      labelEn: 'Value one',
      labelAr: 'القيمة الأولى',
    });
    await expect(
      createReferenceValue(adminContext, {
        categoryId: category.id,
        code: 'VALUE_1',
        labelEn: 'Duplicate',
        labelAr: 'مكرر',
      }),
    ).rejects.toMatchObject({ status: 409 });
    const data = await listReferenceData(adminContext);
    const created = data.find((entry) => entry.code === 'TEST_LOOKUP');
    expect(created?.values).toHaveLength(1);
    expect(created?.values[0]?.code).toBe('VALUE_1');
  });

  it('requires all-branch access for organization-wide reference data and translations', async () => {
    const { createReferenceCategory } = await import('@/lib/settings/reference-data');
    const { upsertLocalizationEntry } = await import('@/lib/settings/localization');
    await expect(
      createReferenceCategory(branchContext, {
        scope: 'ORGANIZATION',
        code: 'BRANCH_ORG_DENIED',
        nameEn: 'Denied',
        nameAr: 'مرفوض',
      }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      createReferenceCategory(branchContext, {
        scope: 'BRANCH',
        branchId: branchAId,
        code: 'BRANCH_LOCAL',
        nameEn: 'Branch local',
        nameAr: 'خاص بالفرع',
      }),
    ).resolves.toMatchObject({ code: 'BRANCH_LOCAL' });
    await expect(
      upsertLocalizationEntry(branchContext, {
        namespace: 'business',
        key: 'branch.denied',
        locale: 'ar',
        value: 'مرفوض',
      }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('blocks protected translation keys and manages business overrides', async () => {
    const { deleteLocalizationEntry, listLocalizationEntries, upsertLocalizationEntry } =
      await import('@/lib/settings/localization');
    await expect(
      upsertLocalizationEntry(adminContext, {
        namespace: 'business',
        key: 'common.protected',
        locale: 'ar',
        value: 'Forbidden',
      }),
    ).rejects.toMatchObject({ status: 400 });
    const entry = await upsertLocalizationEntry(adminContext, {
      namespace: 'business',
      key: 'custom.label',
      locale: 'ar',
      value: 'تسمية مخصصة',
    });
    const entries = await listLocalizationEntries(adminContext, { namespace: 'business' });
    expect(entries.some((item) => item.id === entry.id)).toBe(true);
    await deleteLocalizationEntry(adminContext, entry.id);
    const afterDelete = await listLocalizationEntries(adminContext, { namespace: 'business' });
    expect(afterDelete.some((item) => item.id === entry.id)).toBe(false);
  });

  it('stores per-user preferences without touching another user', async () => {
    const { getUserPreferences, updateUserPreferences } =
      await import('@/lib/settings/preferences');
    const first = await updateUserPreferences(adminContext, {
      preferredLocale: 'en',
      theme: 'system',
      tableDensity: 'compact',
    });
    expect(first.preferredLocale).toBe('en');
    const second = await updateUserPreferences(adminContext, { preferredLocale: 'ar' });
    expect(second.preferredLocale).toBe('ar');
    expect(second.version).toBe(2);
    const stored = await getUserPreferences(adminContext);
    expect(stored.version).toBe(2);
    const other = await getUserPreferences(branchContext);
    expect(other.version).toBe(0);
  });
});

describe('security, backup, modules, and reports', () => {
  it('returns read-only security status without secrets', async () => {
    const { getSecuritySettings } = await import('@/lib/settings/configuration');
    const settings = getSecuritySettings(adminContext);
    expect(settings.editable).toBe(false);
    expect(JSON.stringify(settings)).not.toContain('passwordHash');
    expect(JSON.stringify(settings)).not.toContain('sessionToken');
    await expect(async () => getSecuritySettings(restrictedContext)).rejects.toMatchObject({
      status: 403,
    });
  });

  it('returns module ownership and backup status', async () => {
    const { getBackupStatus, getModulesOverview } = await import('@/lib/settings/configuration');
    const modules = getModulesOverview(adminContext);
    expect(modules.modules.some((module) => module.key === 'hr')).toBe(true);
    const backup = await getBackupStatus(adminContext);
    expect(backup.status).toBe('EMPTY');
    expect(backup.verification).toBe('NOT_CHECKED');
  });

  it('limits dashboard counts and history to accessible branches', async () => {
    const { getSettingsDashboard } = await import('@/lib/settings/configuration');
    const dashboard = await getSettingsDashboard(branchContext);
    expect(dashboard.counts.branches).toBe(1);
    expect(dashboard.recentChanges.some((change) => change.key === 'organization.nameEn')).toBe(
      false,
    );
  });

  it('prevents a branch actor from previewing organization configuration imports', async () => {
    const { previewConfigurationImport } = await import('@/lib/settings/import-export');
    await expect(
      previewConfigurationImport(branchContext, { organization: { nameEn: 'Leaked' } }),
    ).rejects.toMatchObject({ status: 403 });
    const preview = await previewConfigurationImport(branchContext, {
      branches: [{ code: 'MAIN', nameEn: 'Main branch' }],
    });
    expect(preview.valid).toBe(true);
  });

  it('denies confidential exports to restricted users', async () => {
    const { exportConfiguration } = await import('@/lib/settings/import-export');
    await expect(exportConfiguration(restrictedContext)).rejects.toMatchObject({ status: 403 });
  });
});

describe('import and export', () => {
  it('exports non-secret configuration and applies a validated import', async () => {
    const { applyConfigurationImport, exportConfiguration, previewConfigurationImport } =
      await import('@/lib/settings/import-export');
    const exported = await exportConfiguration(adminContext);
    const serialized = JSON.stringify(exported);
    expect(serialized).not.toContain('passwordHash');
    expect(serialized).not.toContain('sessionToken');
    expect(serialized).not.toContain('logoAttachmentId');
    expect(exported.branches.length).toBeGreaterThanOrEqual(2);
    const importPayload = {
      formatVersion: 1 as const,
      organization: { nameEn: 'Imported school', nameAr: 'مدرسة مستوردة' },
    };
    const preview = await previewConfigurationImport(adminContext, importPayload);
    expect(preview.valid).toBe(true);
    expect(preview.changes.some((change) => change.key === 'organization.nameEn')).toBe(true);
    await applyConfigurationImport(adminContext, importPayload);
    const organization = await prisma.organization.findUniqueOrThrow({
      where: { id: organizationId },
    });
    expect(organization.nameEn).toBe('Imported school');
  });

  it('rejects imports that reference unknown branches and leaves data unchanged', async () => {
    const { applyConfigurationImport, previewConfigurationImport } =
      await import('@/lib/settings/import-export');
    const before = await prisma.organization.findUniqueOrThrow({ where: { id: organizationId } });
    const payload = {
      organization: { nameEn: 'Should not apply' },
      branches: [{ code: 'UNKNOWN', nameEn: 'Unknown', nameAr: 'غير معروف' }],
    };
    const preview = await previewConfigurationImport(adminContext, payload);
    expect(preview.valid).toBe(false);
    await expect(applyConfigurationImport(adminContext, payload)).rejects.toMatchObject({
      status: 400,
    });
    const after = await prisma.organization.findUniqueOrThrow({ where: { id: organizationId } });
    expect(after.nameEn).toBe(before.nameEn);
  });

  it('rejects system reference data overwrite', async () => {
    const { previewConfigurationImport } = await import('@/lib/settings/import-export');
    const systemCategory = await prisma.referenceDataCategory.create({
      data: {
        organizationId,
        scopeKey: 'ORG',
        code: 'SYSTEM_LOOKUP',
        nameEn: 'System lookup',
        nameAr: 'قائمة نظامية',
        isSystem: true,
        createdBy: adminContext.user.id,
      },
    });
    const preview = await previewConfigurationImport(adminContext, {
      referenceData: [
        {
          scope: 'ORGANIZATION',
          code: systemCategory.code,
          nameEn: 'Overwrite',
          nameAr: 'استبدال',
          values: [],
        },
      ],
    });
    expect(preview.valid).toBe(false);
    expect(preview.errors.some((error) => error.includes('System reference category'))).toBe(true);
  });
});

describe('branding and confidential access', () => {
  it('stores logos outside the public web root and restricts access', async () => {
    const { getLogoFile, uploadLogo } = await import('@/lib/settings/organization');
    const form = new FormData();
    form.set('file', new File(['\u0089PNG\r\n'], 'logo.png', { type: 'image/png' }));
    await uploadLogo(adminContext, form, 'organization', null);
    const file = await getLogoFile(adminContext, 'organization', null);
    expect(file.mimeType).toBe('image/png');
    expect(file.sizeBytes).toBeGreaterThan(0);
    expect(file.bytes.length).toBeGreaterThan(0);
    const branchForm = new FormData();
    branchForm.set('file', new File(['\u0089PNG\r\n'], 'branch-logo.png', { type: 'image/png' }));
    await uploadLogo(adminContext, branchForm, 'branch', branchBId);
    await expect(getLogoFile(branchContext, 'branch', branchBId)).rejects.toMatchObject({
      status: 403,
    });
  });
});

describe('settings API route', () => {
  it('rejects unauthenticated and CSRF-less writes', async () => {
    const route = await import('@/app/api/v1/admin/settings/[...path]/route');
    const anonymous = await route.GET(
      new Request(`${TEST_ORIGIN}/api/v1/admin/settings/organization`),
      { params: Promise.resolve({ path: ['organization'] }) },
    );
    expect(anonymous.status).toBe(401);
    const session = await loginUser('settings-admin@example.test');
    const noCsrf = await route.POST(
      jsonRequest(
        '/api/v1/admin/settings/organization',
        { nameEn: 'No CSRF' },
        {
          token: session.session.token,
        },
      ),
      { params: Promise.resolve({ path: ['organization'] }) },
    );
    expect(noCsrf.status).toBe(403);
  });

  it('serves export without secrets and denies restricted settings', async () => {
    const route = await import('@/app/api/v1/admin/settings/[...path]/route');
    const adminSession = await loginUser('settings-admin@example.test');
    const exported = await route.GET(
      new Request(`${TEST_ORIGIN}/api/v1/admin/settings/export`, {
        headers: authHeaders(adminSession.session.token, adminSession.session.csrfToken),
      }),
      { params: Promise.resolve({ path: ['export'] }) },
    );
    expect(exported.status).toBe(200);
    const body = await exported.text();
    expect(body).not.toContain('passwordHash');
    expect(body).not.toContain('sessionToken');

    const restrictedSession = await loginUser('settings-restricted@example.test');
    const denied = await route.GET(
      new Request(`${TEST_ORIGIN}/api/v1/admin/settings/security`, {
        headers: authHeaders(restrictedSession.session.token, restrictedSession.session.csrfToken),
      }),
      { params: Promise.resolve({ path: ['security'] }) },
    );
    expect(denied.status).toBe(403);
  });
});
