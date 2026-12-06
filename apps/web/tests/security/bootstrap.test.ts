// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PrismaClient } from '@/src/generated/prisma/client';
import {
  TEST_BOOTSTRAP_TOKEN,
  TEST_ORIGIN,
  createTestDatabase,
  loginUser,
  readJsonResponse,
  type TestDatabase,
} from './helpers';

let database: TestDatabase;
let prisma: PrismaClient;

const setupBody = {
  organization: {
    slug: 'new-school',
    nameEn: 'New School',
    nameAr: 'المدرسة الجديدة',
    baseCurrencyCode: 'SAR',
  },
  branch: { code: 'MAIN', nameEn: 'Main Branch', nameAr: 'الفرع الرئيسي' },
  admin: {
    email: 'owner@example.test',
    nameEn: 'School Owner',
    nameAr: 'مالك المدرسة',
    password: 'AdminSetup123!',
  },
};

beforeAll(async () => {
  database = await createTestDatabase('bootstrap');
  prisma = database.prisma;
});

afterAll(async () => {
  await database.close();
});

describe('first administrator bootstrap', () => {
  it('is disabled when BOOTSTRAP_TOKEN is not configured', async () => {
    const original = process.env.BOOTSTRAP_TOKEN;
    try {
      process.env.BOOTSTRAP_TOKEN = '';
      const { POST } = await import('@/app/api/v1/auth/setup/route');
      const response = await POST(
        new Request(`${TEST_ORIGIN}/api/v1/auth/setup`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', origin: TEST_ORIGIN },
          body: JSON.stringify(setupBody),
        }),
      );
      expect(response.status).toBe(503);
    } finally {
      process.env.BOOTSTRAP_TOKEN = original;
    }
  });

  it('rejects an invalid bootstrap token without creating a user', async () => {
    const { POST } = await import('@/app/api/v1/auth/setup/route');
    const request = new Request(`${TEST_ORIGIN}/api/v1/auth/setup`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: TEST_ORIGIN,
        'x-bootstrap-token': 'wrong-token',
      },
      body: JSON.stringify(setupBody),
    });
    const response = await POST(request);
    expect(response.status).toBe(401);
    expect(await prisma.user.count()).toBe(0);
  });

  it('rejects an unsupported ISO 4217 currency before creating anything', async () => {
    const { POST } = await import('@/app/api/v1/auth/setup/route');
    const request = new Request(`${TEST_ORIGIN}/api/v1/auth/setup`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: TEST_ORIGIN,
        'x-bootstrap-token': TEST_BOOTSTRAP_TOKEN,
      },
      body: JSON.stringify({
        ...setupBody,
        organization: { ...setupBody.organization, baseCurrencyCode: 'ZZZ' },
      }),
    });
    const response = await POST(request);
    expect(response.status).toBe(400);
    expect(await prisma.user.count()).toBe(0);
  });

  it('creates the organization, branch, administrator role and first user once', async () => {
    const { POST } = await import('@/app/api/v1/auth/setup/route');
    const request = new Request(`${TEST_ORIGIN}/api/v1/auth/setup`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: TEST_ORIGIN,
        'x-bootstrap-token': TEST_BOOTSTRAP_TOKEN,
      },
      body: JSON.stringify(setupBody),
    });
    const response = await POST(request);
    expect(response.status).toBe(201);
    const body = await readJsonResponse(response);
    expect(body.ok).toBe(true);
    expect(typeof body.userId).toBe('string');

    const user = await prisma.user.findUniqueOrThrow({ where: { email: 'owner@example.test' } });
    expect(user.passwordHash).not.toBe(setupBody.admin.password);
    expect(user.passwordHash).toMatch(/^\$argon2id\$/);
    expect(user.allBranches).toBe(true);
    const organization = await prisma.organization.findUniqueOrThrow({
      where: { slug: 'new-school' },
    });
    const branch = await prisma.branch.findFirstOrThrow({
      where: { organizationId: organization.id, code: 'MAIN' },
    });
    const role = await prisma.role.findFirstOrThrow({
      where: { organizationId: organization.id, code: 'administrator' },
    });
    expect(
      await prisma.userRole.findFirst({
        where: { organizationId: organization.id, userId: user.id, roleId: role.id },
      }),
    ).not.toBeNull();
    expect(
      await prisma.userBranchAccess.findFirst({
        where: { organizationId: organization.id, userId: user.id, branchId: branch.id },
      }),
    ).not.toBeNull();
    expect(
      await prisma.auditLog.findFirst({
        where: { organizationId: organization.id, action: 'security.bootstrap' },
      }),
    ).not.toBeNull();

    const login = await loginUser('owner@example.test', 'AdminSetup123!');
    expect(login.user.organizationId).toBe(organization.id);
    expect(login.user.roles).toContain('administrator');
  });

  it('refuses a second bootstrap after the first user exists', async () => {
    const { POST } = await import('@/app/api/v1/auth/setup/route');
    const request = new Request(`${TEST_ORIGIN}/api/v1/auth/setup`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: TEST_ORIGIN,
        'x-bootstrap-token': TEST_BOOTSTRAP_TOKEN,
      },
      body: JSON.stringify({
        ...setupBody,
        organization: { ...setupBody.organization, slug: 'second' },
      }),
    });
    const response = await POST(request);
    expect(response.status).toBe(409);
    expect(await prisma.user.count()).toBe(1);
  });
});
