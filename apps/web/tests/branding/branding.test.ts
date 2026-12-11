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
import { pngFile, webpFile } from '../settings/image-fixtures';

let database: TestDatabase;
let prisma: PrismaClient;
let organizationId: string;
let branchId: string;
let otherOrganizationId: string;
let adminContext: AuthContext;
let restrictedContext: AuthContext;

async function contextFor(email: string): Promise<AuthContext> {
  const session = await loginUser(email);
  const { getSessionFromRequest } = await import('@/lib/security/session');
  const context = await getSessionFromRequest(
    new Request(`${TEST_ORIGIN}/admin/settings/branding`, {
      headers: authHeaders(session.session.token, session.session.csrfToken),
    }),
  );
  if (!context) throw new Error('Session context was not created');
  return context;
}

beforeAll(async () => {
  database = await createTestDatabase('branding');
  prisma = database.prisma;
  const organization = await createOrganization(prisma, 'branding-a', 'MAIN');
  organizationId = organization.organizationId;
  branchId = organization.branchId;
  const other = await createOrganization(prisma, 'branding-b', 'MAIN');
  otherOrganizationId = other.organizationId;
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
    branchId,
    email: 'branding-admin@example.test',
    roleId: adminRole.id,
    allBranches: true,
  });
  adminContext = await contextFor('branding-admin@example.test');

  const restrictedRole = await createRole(prisma, organizationId, 'branding-viewer', [
    'settings.dashboard.view',
  ]);
  await createTestUser(prisma, {
    organizationId,
    branchId,
    email: 'branding-viewer@example.test',
    roleId: restrictedRole.id,
  });
  restrictedContext = await contextFor('branding-viewer@example.test');
});

afterAll(async () => {
  await database.close();
});

describe('institution branding', () => {
  it('updates bilingual names, short names, slogans, and records configuration history', async () => {
    const { getOrganizationSettings, updateBrandingSettings } =
      await import('@/lib/settings/organization');
    const updated = await updateBrandingSettings(adminContext, {
      nameEn: 'Al Noor International School',
      nameAr: 'مدرسة النور الدولية',
      shortNameEn: 'Al Noor',
      shortNameAr: 'النور',
      sloganEn: 'Learning for a better future',
      sloganAr: 'التعلم من أجل مستقبل أفضل',
    });
    expect(updated.nameEn).toBe('Al Noor International School');
    expect(updated.nameAr).toBe('مدرسة النور الدولية');
    expect(updated.shortNameEn).toBe('Al Noor');
    expect(updated.sloganAr).toBe('التعلم من أجل مستقبل أفضل');

    const history = await prisma.configurationChange.findMany({
      where: { organizationId, key: 'organization.sloganEn' },
      orderBy: { createdAt: 'desc' },
    });
    expect(history[0]?.newValueJson).toContain('Learning for a better future');
    const audit = await prisma.auditLog.findFirst({
      where: { organizationId, action: 'settings.branding.updated' },
      orderBy: { createdAt: 'desc' },
    });
    expect(audit).not.toBeNull();

    const reloaded = await getOrganizationSettings(adminContext);
    expect(reloaded.shortNameAr).toBe('النور');
  });

  it('rejects branding changes without the branding permission', async () => {
    const { updateBrandingSettings } = await import('@/lib/settings/organization');
    await expect(
      updateBrandingSettings(restrictedContext, { nameEn: 'Unauthorized name' }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('keeps branding isolated per organization', async () => {
    const { getOrganizationSettings, updateBrandingSettings } =
      await import('@/lib/settings/organization');
    const { getPublicBranding } = await import('@/lib/branding/branding');
    await updateBrandingSettings(adminContext, {
      nameEn: 'Al Noor International School',
      nameAr: 'مدرسة النور الدولية',
    });
    const other = await prisma.organization.findUniqueOrThrow({
      where: { id: otherOrganizationId },
    });
    expect(other.nameEn).toBe('Organization branding-b');
    expect(await getPublicBranding('branding-b')).toMatchObject({
      nameEn: 'Organization branding-b',
    });
    expect((await getOrganizationSettings(adminContext)).nameEn).toBe(
      'Al Noor International School',
    );
  });

  it('validates and stores PNG and WebP logos and serves only the public logo asset', async () => {
    const { getOrganizationSettings, uploadLogo } = await import('@/lib/settings/organization');
    const form = new FormData();
    form.set('file', pngFile('brand.png'));
    const updated = await uploadLogo(adminContext, form, 'organization', null);
    expect(updated.logo?.mimeType).toBe('image/png');
    expect(updated.logo?.url).toContain('/api/v1/admin/settings/branding/logo');

    const route = await import('@/app/api/v1/branding/logo/route');
    const response = await route.GET(
      new Request(
        `${TEST_ORIGIN}/api/v1/branding/logo?organizationSlug=${encodeURIComponent('branding-a')}`,
      ),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('image/png');
    expect((await response.arrayBuffer()).byteLength).toBeGreaterThan(0);

    const webpForm = new FormData();
    webpForm.set('file', webpFile('brand.webp'));
    const webpUpdated = await uploadLogo(adminContext, webpForm, 'organization', null);
    expect(webpUpdated.logo?.mimeType).toBe('image/webp');
    const webpResponse = await route.GET(
      new Request(
        `${TEST_ORIGIN}/api/v1/branding/logo?organizationSlug=${encodeURIComponent('branding-a')}`,
      ),
    );
    expect(webpResponse.headers.get('content-type')).toBe('image/webp');
    expect((await getOrganizationSettings(adminContext)).logo?.mimeType).toBe('image/webp');
  });

  it('rejects SVG, fake image content, extension mismatches, and undersized logos', async () => {
    const { uploadLogo } = await import('@/lib/settings/organization');
    const cases: Array<{ file: File; status: number }> = [
      {
        file: new File(['<svg xmlns="http://www.w3.org/2000/svg"></svg>'], 'logo.svg', {
          type: 'image/svg+xml',
        }),
        status: 415,
      },
      {
        file: new File(['not a real png'], 'logo.png', { type: 'image/png' }),
        status: 415,
      },
      {
        file: pngFile('logo.jpg'),
        status: 415,
      },
      {
        file: pngFile('tiny.png', 8, 8),
        status: 400,
      },
      {
        file: new File([new Uint8Array(2 * 1024 * 1024 + 1)], 'large.png', {
          type: 'image/png',
        }),
        status: 413,
      },
    ];
    for (const testCase of cases) {
      const form = new FormData();
      form.set('file', testCase.file);
      await expect(uploadLogo(adminContext, form, 'organization', null)).rejects.toMatchObject({
        status: testCase.status,
      });
    }
  });

  it('removes the logo and falls back to the default placeholder', async () => {
    const { getOrganizationSettings, removeLogo } = await import('@/lib/settings/organization');
    await removeLogo(adminContext, 'organization', null);
    expect((await getOrganizationSettings(adminContext)).logo).toBeNull();
    const route = await import('@/app/api/v1/branding/logo/route');
    const response = await route.GET(
      new Request(
        `${TEST_ORIGIN}/api/v1/branding/logo?organizationSlug=${encodeURIComponent('branding-a')}`,
      ),
    );
    expect(response.status).toBe(404);
  });

  it('does not expose another organization logo or an unknown organization', async () => {
    const route = await import('@/app/api/v1/branding/logo/route');
    const unknown = await route.GET(
      new Request(`${TEST_ORIGIN}/api/v1/branding/logo?organizationSlug=does-not-exist`),
    );
    expect(unknown.status).toBe(404);
    const other = await route.GET(
      new Request(
        `${TEST_ORIGIN}/api/v1/branding/logo?organizationSlug=${encodeURIComponent('branding-b')}`,
      ),
    );
    expect(other.status).toBe(404);
  });

  it('enforces authentication and CSRF on the branding settings API', async () => {
    const route = await import('@/app/api/v1/admin/settings/[...path]/route');
    const anonymous = await route.GET(
      new Request(`${TEST_ORIGIN}/api/v1/admin/settings/branding`),
      { params: Promise.resolve({ path: ['branding'] }) },
    );
    expect(anonymous.status).toBe(401);
    const session = await loginUser('branding-admin@example.test');
    const withoutCsrf = await route.POST(
      new Request(`${TEST_ORIGIN}/api/v1/admin/settings/branding`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: TEST_ORIGIN,
          ...authHeaders(session.session.token),
        },
        body: JSON.stringify({ nameEn: 'No CSRF' }),
      }),
      { params: Promise.resolve({ path: ['branding'] }) },
    );
    expect(withoutCsrf.status).toBe(403);
  });
});
