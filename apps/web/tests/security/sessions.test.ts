// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PrismaClient } from '@/src/generated/prisma/client';
import { SECURITY_PERMISSION_CODES } from '@/lib/security/constants';
import {
  TEST_ORIGIN,
  TEST_PASSWORD,
  authHeaders,
  createOrganization,
  createRole,
  createTestDatabase,
  createTestUser,
  jsonRequest,
  loginUser,
  readJsonResponse,
  responseCookies,
  type TestDatabase,
} from './helpers';

let database: TestDatabase;
let prisma: PrismaClient;
let organizationId: string;
let branchId: string;
let _adminUserId: string;
let targetUserId: string;

beforeAll(async () => {
  database = await createTestDatabase('sessions');
  prisma = database.prisma;
  const organization = await createOrganization(prisma, 'sessions-school');
  organizationId = organization.organizationId;
  branchId = organization.branchId;
  const role = await createRole(prisma, organizationId, 'administrator', SECURITY_PERMISSION_CODES);
  _adminUserId = (
    await createTestUser(prisma, {
      organizationId,
      branchId,
      email: 'sessions-admin@example.test',
      roleId: role.id,
      allBranches: true,
    })
  ).id;
  targetUserId = (
    await createTestUser(prisma, {
      organizationId,
      branchId,
      email: 'sessions-target@example.test',
      roleId: role.id,
      allBranches: true,
    })
  ).id;
});

afterAll(async () => {
  await database.close();
});

describe('session lifecycle and concurrency', () => {
  it('supports independent sessions and logout of only the selected session', async () => {
    const first = await loginUser('sessions-target@example.test');
    const second = await loginUser('sessions-target@example.test');
    const { GET } = await import('@/app/api/v1/auth/me/route');
    const { POST: logout } = await import('@/app/api/v1/auth/logout/route');

    const firstMe = await GET(
      new Request(`${TEST_ORIGIN}/api/v1/auth/me`, {
        headers: authHeaders(first.session.token),
      }),
    );
    const secondMe = await GET(
      new Request(`${TEST_ORIGIN}/api/v1/auth/me`, {
        headers: authHeaders(second.session.token),
      }),
    );
    expect(firstMe.status).toBe(200);
    expect(secondMe.status).toBe(200);

    const logoutResponse = await logout(
      new Request(`${TEST_ORIGIN}/api/v1/auth/logout`, {
        method: 'POST',
        headers: authHeaders(first.session.token, first.session.csrfToken),
      }),
    );
    expect(logoutResponse.status).toBe(204);

    const firstAfter = await GET(
      new Request(`${TEST_ORIGIN}/api/v1/auth/me`, {
        headers: authHeaders(first.session.token),
      }),
    );
    const secondAfter = await GET(
      new Request(`${TEST_ORIGIN}/api/v1/auth/me`, {
        headers: authHeaders(second.session.token),
      }),
    );
    expect(firstAfter.status).toBe(401);
    expect(secondAfter.status).toBe(200);
  });

  it('revokes an expired idle session and rejects it afterwards', async () => {
    const session = await loginUser('sessions-target@example.test');
    const tokenHash = (await import('@/lib/security/tokens')).hashToken(session.session.token);
    await prisma.session.update({
      where: { tokenHash },
      data: {
        idleExpiresAt: new Date(Date.now() - 60_000),
        absoluteExpiresAt: new Date(Date.now() + 60_000),
      },
    });
    const { GET } = await import('@/app/api/v1/auth/me/route');
    const response = await GET(
      new Request(`${TEST_ORIGIN}/api/v1/auth/me`, {
        headers: authHeaders(session.session.token),
      }),
    );
    expect(response.status).toBe(401);
    const stored = await prisma.session.findUniqueOrThrow({ where: { tokenHash } });
    expect(stored.revokedAt).not.toBeNull();
    expect(stored.revokedReason).toBe('expired');
  });

  it('allows an administrator to revoke a session during active use', async () => {
    const admin = await loginUser('sessions-admin@example.test');
    const target = await loginUser('sessions-target@example.test');
    const tokenHash = (await import('@/lib/security/tokens')).hashToken(target.session.token);
    const stored = await prisma.session.findUniqueOrThrow({ where: { tokenHash } });
    const { POST } = await import('@/app/api/v1/admin/sessions/[id]/revoke/route');
    const response = await POST(
      jsonRequest(
        `/api/v1/admin/sessions/${stored.id}/revoke`,
        {},
        {
          token: admin.session.token,
          csrfToken: admin.session.csrfToken,
        },
      ),
      { params: Promise.resolve({ id: stored.id }) },
    );
    expect(response.status).toBe(204);
    const { GET } = await import('@/app/api/v1/auth/me/route');
    const after = await GET(
      new Request(`${TEST_ORIGIN}/api/v1/auth/me`, {
        headers: authHeaders(target.session.token),
      }),
    );
    expect(after.status).toBe(401);
  });

  it('handles simultaneous logins without duplicate or lost sessions', async () => {
    const { POST } = await import('@/app/api/v1/auth/login/route');
    const responses = await Promise.all(
      Array.from({ length: 10 }, () =>
        POST(
          jsonRequest('/api/v1/auth/login', {
            email: 'sessions-target@example.test',
            password: TEST_PASSWORD,
          }),
        ),
      ),
    );
    expect(responses.every((response) => response.status === 200)).toBe(true);
    const tokens = responses.map((response) => responseCookies(response).session);
    expect(new Set(tokens).size).toBe(10);
    const active = await prisma.session.count({
      where: { userId: targetUserId, revokedAt: null },
    });
    expect(active).toBeGreaterThanOrEqual(10);
    const attempts = await prisma.loginAttempt.count({
      where: { userId: targetUserId, success: true },
    });
    expect(attempts).toBeGreaterThanOrEqual(10);
  });

  it('handles concurrent authenticated requests with one session', async () => {
    const session = await loginUser('sessions-target@example.test');
    const { GET } = await import('@/app/api/v1/auth/me/route');
    const responses = await Promise.all(
      Array.from({ length: 20 }, () =>
        GET(
          new Request(`${TEST_ORIGIN}/api/v1/auth/me`, {
            headers: authHeaders(session.session.token),
          }),
        ),
      ),
    );
    expect(responses.every((response) => response.status === 200)).toBe(true);
  });

  it('revokes all target sessions through the administrator endpoint', async () => {
    const admin = await loginUser('sessions-admin@example.test');
    const targetOne = await loginUser('sessions-target@example.test');
    const targetTwo = await loginUser('sessions-target@example.test');
    const { POST } = await import('@/app/api/v1/admin/users/[id]/sessions/revoke/route');
    const response = await POST(
      jsonRequest(
        `/api/v1/admin/users/${targetUserId}/sessions/revoke`,
        {},
        {
          token: admin.session.token,
          csrfToken: admin.session.csrfToken,
        },
      ),
      { params: Promise.resolve({ id: targetUserId }) },
    );
    expect(response.status).toBe(200);
    const body = await readJsonResponse(response);
    expect(Number(body.revoked)).toBeGreaterThanOrEqual(2);
    const { GET } = await import('@/app/api/v1/auth/me/route');
    for (const session of [targetOne, targetTwo]) {
      const me = await GET(
        new Request(`${TEST_ORIGIN}/api/v1/auth/me`, {
          headers: authHeaders(session.session.token),
        }),
      );
      expect(me.status).toBe(401);
    }
  });

  it('does not expose session tokens or CSRF hashes through admin session listings', async () => {
    const admin = await loginUser('sessions-admin@example.test');
    await loginUser('sessions-target@example.test');
    const { GET } = await import('@/app/api/v1/admin/users/[id]/sessions/route');
    const response = await GET(
      new Request(`${TEST_ORIGIN}/api/v1/admin/users/${targetUserId}/sessions`, {
        headers: authHeaders(admin.session.token),
      }),
      { params: Promise.resolve({ id: targetUserId }) },
    );
    expect(response.status).toBe(200);
    const text = JSON.stringify(await readJsonResponse(response));
    expect(text).not.toContain('tokenHash');
    expect(text).not.toContain('csrfTokenHash');
    expect(text).not.toContain('passwordHash');
  });
});
