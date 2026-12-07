// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PrismaClient } from '@/src/generated/prisma/client';
import type { AuthContext } from '@/lib/security/session';
import { ensureSecurityPermissions } from '@/lib/security/permissions';
import { updateOrganizationSchema } from '@/lib/academic/schemas';
import { updateCurrencySettingsSchema } from '@/lib/configuration/schemas';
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
let branchId: string;
let adminContext: AuthContext;
let branchContext: AuthContext;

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

beforeAll(async () => {
  database = await createTestDatabase('configuration');
  prisma = database.prisma;
  const organization = await createOrganization(prisma, 'configuration-test', 'C1');
  organizationId = organization.organizationId;
  branchId = organization.branchId;
  await ensureSecurityPermissions(prisma);
  const permissions = await prisma.permission.findMany({ select: { code: true } });
  const role = await createRole(
    prisma,
    organizationId,
    'configuration-administrator',
    permissions.map((permission) => permission.code),
  );
  await createTestUser(prisma, {
    organizationId,
    branchId,
    email: 'configuration-admin@example.test',
    roleId: role.id,
    allBranches: true,
  });
  await createTestUser(prisma, {
    organizationId,
    branchId,
    email: 'configuration-branch@example.test',
    roleId: role.id,
    allBranches: false,
  });
  adminContext = await contextFor('configuration-admin@example.test');
  branchContext = await contextFor('configuration-branch@example.test');
});

afterAll(async () => {
  await database.close();
});

describe('organization identity configuration', () => {
  it('updates organization identity, locale, and time zone with an audit event', async () => {
    const academic = await import('@/lib/academic/service');
    const updated = await academic.updateOrganization(adminContext, {
      nameEn: 'Updated School',
      nameAr: 'المدرسة المحدثة',
      defaultLocale: 'en',
      timeZone: 'Asia/Riyadh',
    });
    expect(updated.nameEn).toBe('Updated School');
    expect(updated.defaultLocale).toBe('en');
    expect(updated.timeZone).toBe('Asia/Riyadh');
    const audit = await prisma.auditLog.findFirst({
      where: { organizationId, action: 'organization.updated' },
    });
    expect(audit).not.toBeNull();
  });

  it('rejects invalid IANA time zones before persistence', () => {
    expect(updateOrganizationSchema.safeParse({ timeZone: 'Mars/Olympus' }).success).toBe(false);
    expect(updateOrganizationSchema.safeParse({ timeZone: 'Asia/Riyadh' }).success).toBe(true);
  });

  it('requires all-branch access for organization-wide identity changes', async () => {
    const academic = await import('@/lib/academic/service');
    await expect(
      academic.updateOrganization(branchContext, { nameEn: 'Nope' }),
    ).rejects.toMatchObject({ status: 403 });
  });
});

describe('currency configuration', () => {
  it('reads the base currency and enabled currencies', async () => {
    const currency = await import('@/lib/configuration/currency');
    const settings = await currency.getCurrencySettings(adminContext);
    expect(settings.baseCurrencyCode).toBe('USD');
    expect(settings.currencies.some((entry) => entry.code === 'USD')).toBe(true);
    expect(settings.availableCodes).toContain('SAR');
  });

  it('updates precision, rounding, and enabled currencies', async () => {
    const currency = await import('@/lib/configuration/currency');
    const settings = await currency.updateCurrencySettings(adminContext, {
      baseCurrencyCode: 'USD',
      currencyPrecision: 3,
      roundingMode: 'half_even',
      currencies: [
        { code: 'USD', isEnabled: true, precisionOverride: null },
        { code: 'SAR', isEnabled: true, precisionOverride: 2 },
      ],
    });
    expect(settings.currencyPrecision).toBe(3);
    expect(settings.roundingMode).toBe('half_even');
    expect(settings.currencies.map((entry) => entry.code)).toEqual(['SAR', 'USD']);
    const organization = await prisma.organization.findUniqueOrThrow({
      where: { id: organizationId },
    });
    expect(organization.currencyPrecision).toBe(3);
    expect(organization.roundingMode).toBe('half_even');
    const audit = await prisma.auditLog.findFirst({
      where: { organizationId, action: 'organization.currency_updated' },
    });
    expect(audit).not.toBeNull();
  });

  it('rejects a disabled or missing base currency', () => {
    expect(
      updateCurrencySettingsSchema.safeParse({
        baseCurrencyCode: 'USD',
        currencyPrecision: 2,
        roundingMode: 'half_up',
        currencies: [{ code: 'USD', isEnabled: false }],
      }).success,
    ).toBe(false);
    expect(
      updateCurrencySettingsSchema.safeParse({
        baseCurrencyCode: 'USD',
        currencyPrecision: 2,
        roundingMode: 'half_up',
        currencies: [{ code: 'SAR', isEnabled: true }],
      }).success,
    ).toBe(false);
  });

  it('requires all-branch access for currency configuration', async () => {
    const currency = await import('@/lib/configuration/currency');
    await expect(
      currency.updateCurrencySettings(branchContext, {
        baseCurrencyCode: 'USD',
        currencyPrecision: 2,
        roundingMode: 'half_up',
        currencies: [{ code: 'USD', isEnabled: true }],
      }),
    ).rejects.toMatchObject({ status: 403 });
  });
});
