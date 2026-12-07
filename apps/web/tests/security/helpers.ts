// @vitest-environment node
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { vi } from 'vitest';
import type { PrismaClient } from '@/src/generated/prisma/client';
import { applyAllMigrations } from '../sqlite/apply-migrations';

export const TEST_ORIGIN = 'http://localhost';
export const TEST_PASSWORD = 'TestPassword123!';
export const TEST_BOOTSTRAP_TOKEN = 'bootstrap-token-for-security-tests-0123456789';

export interface TestDatabase {
  directory: string;
  databasePath: string;
  prisma: PrismaClient;
  close: () => Promise<void>;
}

export async function createTestDatabase(prefix: string): Promise<TestDatabase> {
  const directory = await fsp.mkdtemp(path.join(os.tmpdir(), `sms-${prefix}-`));
  const databasePath = path.join(directory, 'school.db');
  process.env.DATABASE_URL = `file:${databasePath}`;
  process.env.UPLOAD_DIR = path.join(directory, 'uploads');
  process.env.BACKUP_DIR = path.join(directory, 'backups');
  process.env.LOG_DIR = path.join(directory, 'logs');
  process.env.APP_ORIGIN = TEST_ORIGIN;
  process.env.SESSION_COOKIE_SECURE = 'false';
  process.env.SESSION_IDLE_MINUTES = '30';
  process.env.SESSION_ABSOLUTE_HOURS = '12';
  process.env.LOGIN_MAX_ATTEMPTS = '3';
  process.env.LOGIN_LOCK_MINUTES = '15';
  process.env.PASSWORD_MIN_LENGTH = '12';
  process.env.PASSWORD_MAX_LENGTH = '128';
  process.env.PASSWORD_REQUIRE_UPPER = 'true';
  process.env.PASSWORD_REQUIRE_LOWER = 'true';
  process.env.PASSWORD_REQUIRE_NUMBER = 'true';
  process.env.PASSWORD_REQUIRE_SYMBOL = 'false';
  process.env.PASSWORD_RESET_TOKEN_MINUTES = '30';
  process.env.BOOTSTRAP_TOKEN = TEST_BOOTSTRAP_TOKEN;

  applyAllMigrations(databasePath);
  vi.resetModules();
  const { prisma } = await import('@/lib/db');
  return {
    directory,
    databasePath,
    prisma,
    close: async () => {
      await prisma.$disconnect();
      await fsp.rm(directory, { recursive: true, force: true });
    },
  };
}

export interface TestOrganization {
  organizationId: string;
  branchId: string;
  branchCode: string;
}

export async function createOrganization(
  prisma: PrismaClient,
  slug: string,
  branchCode = 'MAIN',
): Promise<TestOrganization> {
  await prisma.currency.upsert({
    where: { code: 'USD' },
    create: { code: 'USD', nameEn: 'US Dollar', nameAr: 'دولار', minorUnits: 2 },
    update: {},
  });
  const organization = await prisma.organization.create({
    data: {
      slug,
      nameEn: `Organization ${slug}`,
      nameAr: `المؤسسة ${slug}`,
      baseCurrencyCode: 'USD',
    },
  });
  await prisma.organizationCurrency.create({
    data: {
      organizationId: organization.id,
      currencyCode: 'USD',
      isEnabled: true,
    },
  });
  const branch = await prisma.branch.create({
    data: {
      organizationId: organization.id,
      code: branchCode,
      nameEn: `Branch ${branchCode}`,
      nameAr: `الفرع ${branchCode}`,
    },
  });
  return { organizationId: organization.id, branchId: branch.id, branchCode };
}

export async function createRole(
  prisma: PrismaClient,
  organizationId: string,
  code: string,
  permissionCodes: readonly string[],
) {
  const permissions = await prisma.permission.findMany({
    where: { code: { in: [...permissionCodes] } },
    select: { id: true },
  });
  if (permissions.length !== permissionCodes.length) {
    throw new Error(`Unknown permissions for role ${code}`);
  }
  const role = await prisma.role.create({
    data: {
      organizationId,
      code,
      nameEn: code,
      nameAr: code,
      isSystem: code === 'administrator',
    },
  });
  await prisma.rolePermission.createMany({
    data: permissions.map((permission) => ({ roleId: role.id, permissionId: permission.id })),
  });
  return role;
}

export async function createTestUser(
  prisma: PrismaClient,
  input: {
    organizationId: string;
    branchId?: string;
    email: string;
    password?: string;
    roleId?: string;
    allBranches?: boolean;
    isActive?: boolean;
  },
) {
  const { hashPassword } = await import('@/lib/security/password');
  const user = await prisma.user.create({
    data: {
      organizationId: input.organizationId,
      email: input.email.toLowerCase(),
      nameEn: input.email,
      nameAr: input.email,
      passwordHash: await hashPassword(input.password ?? TEST_PASSWORD),
      allBranches: input.allBranches ?? false,
      isActive: input.isActive ?? true,
    },
  });
  if (input.roleId) {
    await prisma.userRole.create({
      data: {
        organizationId: input.organizationId,
        userId: user.id,
        roleId: input.roleId,
      },
    });
  }
  if (input.branchId) {
    await prisma.userBranchAccess.create({
      data: {
        organizationId: input.organizationId,
        userId: user.id,
        branchId: input.branchId,
      },
    });
  }
  return user;
}

export async function loginUser(email: string, password = TEST_PASSWORD) {
  const { login } = await import('@/lib/security/auth');
  const request = new Request(`${TEST_ORIGIN}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: TEST_ORIGIN },
    body: JSON.stringify({ email, password }),
  });
  return login({ email, password }, request);
}

export function authHeaders(token: string, csrfToken?: string): HeadersInit {
  return {
    origin: TEST_ORIGIN,
    cookie: csrfToken
      ? `sms_session=${encodeURIComponent(token)}; sms_csrf=${encodeURIComponent(csrfToken)}`
      : `sms_session=${encodeURIComponent(token)}`,
    'x-csrf-token': csrfToken ?? '',
  };
}

export function jsonRequest(
  pathname: string,
  body: unknown,
  options: { method?: string; token?: string; csrfToken?: string; origin?: string } = {},
): Request {
  return new Request(`${TEST_ORIGIN}${pathname}`, {
    method: options.method ?? 'POST',
    headers: {
      'content-type': 'application/json',
      origin: options.origin ?? TEST_ORIGIN,
      ...(options.token ? authHeaders(options.token, options.csrfToken) : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

export function formRequest(
  pathname: string,
  form: FormData,
  options: { token?: string; csrfToken?: string; origin?: string } = {},
): Request {
  return new Request(`${TEST_ORIGIN}${pathname}`, {
    method: 'POST',
    headers: {
      origin: options.origin ?? TEST_ORIGIN,
      ...(options.token ? authHeaders(options.token, options.csrfToken) : {}),
    },
    body: form,
  });
}

export function responseCookies(response: Response): { session: string; csrf: string } {
  const values = response.headers.getSetCookie?.() ?? [response.headers.get('set-cookie') ?? ''];
  let session = '';
  let csrf = '';
  for (const value of values) {
    const firstPart = value.split(';')[0] ?? '';
    if (firstPart.startsWith('sms_session=')) {
      session = decodeURIComponent(firstPart.slice('sms_session='.length));
    }
    if (firstPart.startsWith('sms_csrf=')) {
      csrf = decodeURIComponent(firstPart.slice('sms_csrf='.length));
    }
  }
  return { session, csrf };
}

export async function readJsonResponse(response: Response): Promise<Record<string, unknown>> {
  return (await response.json()) as Record<string, unknown>;
}
