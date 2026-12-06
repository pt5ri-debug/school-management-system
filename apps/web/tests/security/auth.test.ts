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
let adminUserId: string;

beforeAll(async () => {
  database = await createTestDatabase('auth');
  prisma = database.prisma;
  const organization = await createOrganization(prisma, 'auth-school');
  organizationId = organization.organizationId;
  branchId = organization.branchId;
  const adminRole = await createRole(
    prisma,
    organizationId,
    'administrator',
    SECURITY_PERMISSION_CODES,
  );
  const admin = await createTestUser(prisma, {
    organizationId,
    branchId,
    email: 'admin@example.test',
    roleId: adminRole.id,
    allBranches: true,
  });
  adminUserId = admin.id;
});

afterAll(async () => {
  await database.close();
});

describe('authentication and session foundation', () => {
  it('signs in with Argon2id and sets secure session cookies without exposing hashes', async () => {
    const { POST } = await import('@/app/api/v1/auth/login/route');
    const response = await POST(
      jsonRequest('/api/v1/auth/login', {
        email: 'ADMIN@example.test',
        password: TEST_PASSWORD,
      }),
    );
    expect(response.status).toBe(200);
    const body = await readJsonResponse(response);
    expect(body.user).toMatchObject({ email: 'admin@example.test', allBranches: true });
    expect(JSON.stringify(body)).not.toContain('passwordHash');
    expect(JSON.stringify(body)).not.toContain(TEST_PASSWORD);

    const cookies = responseCookies(response);
    expect(cookies.session).toMatch(/^[A-Za-z0-9_-]{20,}$/);
    expect(cookies.csrf).toMatch(/^[A-Za-z0-9_-]{20,}$/);
    const setCookies = response.headers.getSetCookie?.() ?? [];
    expect(
      setCookies.some((value) => value.startsWith('sms_session=') && /HttpOnly/i.test(value)),
    ).toBe(true);
    expect(
      setCookies.some((value) => value.startsWith('sms_csrf=') && !/HttpOnly/i.test(value)),
    ).toBe(true);
    expect(setCookies.every((value) => /SameSite=Strict/i.test(value))).toBe(true);

    const session = await prisma.session.findFirst({ where: { userId: adminUserId } });
    expect(session).not.toBeNull();
    expect(session?.tokenHash).not.toBe(cookies.session);
    expect(session?.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(session?.csrfTokenHash).toMatch(/^[a-f0-9]{64}$/);
    const attempt = await prisma.loginAttempt.findFirst({
      where: { userId: adminUserId, success: true },
    });
    expect(attempt).not.toBeNull();
  });

  it('rejects an invalid password with a generic response and logs the attempt', async () => {
    const { POST } = await import('@/app/api/v1/auth/login/route');
    const response = await POST(
      jsonRequest('/api/v1/auth/login', {
        email: 'admin@example.test',
        password: 'WrongPassword123!',
      }),
    );
    expect(response.status).toBe(401);
    const body = await readJsonResponse(response);
    expect(body).toEqual({ error: 'invalid_credentials', message: 'Unable to sign in' });
    const failed = await prisma.loginAttempt.findFirst({
      where: { userId: adminUserId, success: false, failureReason: 'invalid_credentials' },
    });
    expect(failed).not.toBeNull();
  });

  it('rejects a mismatched request origin', async () => {
    const { POST } = await import('@/app/api/v1/auth/login/route');
    const response = await POST(
      jsonRequest(
        '/api/v1/auth/login',
        { email: 'admin@example.test', password: TEST_PASSWORD },
        { origin: 'http://evil.example' },
      ),
    );
    expect(response.status).toBe(403);
    expect((await readJsonResponse(response)).error).toBe('invalid_origin');
  });

  it('requires CSRF and revokes the session on logout', async () => {
    const { POST } = await import('@/app/api/v1/auth/logout/route');
    const session = await loginUser('admin@example.test');
    const request = new Request(`${TEST_ORIGIN}/api/v1/auth/logout`, {
      method: 'POST',
      headers: authHeaders(session.session.token, session.session.csrfToken),
    });
    const response = await POST(request);
    expect(response.status).toBe(204);
    expect(response.headers.getSetCookie?.().some((value) => value.includes('sms_session=;'))).toBe(
      true,
    );

    const { GET } = await import('@/app/api/v1/auth/me/route');
    const me = await GET(
      new Request(`${TEST_ORIGIN}/api/v1/auth/me`, {
        headers: authHeaders(session.session.token),
      }),
    );
    expect(me.status).toBe(401);
  });

  it('rejects logout without the CSRF header', async () => {
    const { POST } = await import('@/app/api/v1/auth/logout/route');
    const session = await loginUser('admin@example.test');
    const response = await POST(
      new Request(`${TEST_ORIGIN}/api/v1/auth/logout`, {
        method: 'POST',
        headers: authHeaders(session.session.token),
      }),
    );
    expect(response.status).toBe(403);
    expect((await readJsonResponse(response)).error).toBe('csrf_failed');
  });

  it('rotates the session on a second login and revokes the prior token', async () => {
    const first = await loginUser('admin@example.test');
    const { login } = await import('@/lib/security/auth');
    const second = await login(
      { email: 'admin@example.test', password: TEST_PASSWORD },
      new Request(`${TEST_ORIGIN}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: TEST_ORIGIN },
        body: JSON.stringify({ email: 'admin@example.test', password: TEST_PASSWORD }),
      }),
      first.session.token,
    );
    expect(second.session.token).not.toBe(first.session.token);
    const oldSession = await prisma.session.findUnique({
      where: { tokenHash: (await import('@/lib/security/tokens')).hashToken(first.session.token) },
    });
    expect(oldSession?.revokedAt).not.toBeNull();
  });

  it('requires authentication for the current-user endpoint', async () => {
    const { GET } = await import('@/app/api/v1/auth/me/route');
    const response = await GET(new Request(`${TEST_ORIGIN}/api/v1/auth/me`));
    expect(response.status).toBe(401);
  });

  it('returns only the current user and permissions', async () => {
    const session = await loginUser('admin@example.test');
    const { GET } = await import('@/app/api/v1/auth/me/route');
    const response = await GET(
      new Request(`${TEST_ORIGIN}/api/v1/auth/me`, {
        headers: authHeaders(session.session.token),
      }),
    );
    expect(response.status).toBe(200);
    const body = await readJsonResponse(response);
    expect(body.user).toMatchObject({ id: adminUserId, organizationId });
    expect(body.permissions).toContain('security.user.view');
    expect(JSON.stringify(body)).not.toContain('passwordHash');
    expect(JSON.stringify(body)).not.toContain(session.session.token);
  });

  it('locks an account after the configured number of failures', async () => {
    const role = await prisma.role.findFirstOrThrow({
      where: { organizationId, code: 'administrator' },
    });
    const user = await createTestUser(prisma, {
      organizationId,
      branchId,
      email: 'lockout@example.test',
      roleId: role.id,
    });
    const { POST } = await import('@/app/api/v1/auth/login/route');
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const response = await POST(
        jsonRequest('/api/v1/auth/login', {
          email: user.email,
          password: 'WrongPassword123!',
        }),
      );
      expect(response.status).toBe(401);
    }
    const locked = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(locked.lockedUntil).not.toBeNull();
    const response = await POST(
      jsonRequest('/api/v1/auth/login', { email: user.email, password: TEST_PASSWORD }),
    );
    expect(response.status).toBe(401);
    const lockedAttempt = await prisma.loginAttempt.findFirst({
      where: { userId: user.id, success: false, failureReason: 'temporarily_locked' },
      orderBy: { createdAt: 'desc' },
    });
    expect(lockedAttempt).not.toBeNull();
  });

  it('changes a password, revokes other sessions, and keeps the current session valid', async () => {
    const role = await prisma.role.findFirstOrThrow({
      where: { organizationId, code: 'administrator' },
    });
    const user = await createTestUser(prisma, {
      organizationId,
      branchId,
      email: 'password@example.test',
      roleId: role.id,
    });
    const first = await loginUser(user.email);
    const second = await loginUser(user.email);
    const { POST } = await import('@/app/api/v1/auth/password/route');
    const response = await POST(
      jsonRequest(
        '/api/v1/auth/password',
        { currentPassword: TEST_PASSWORD, newPassword: 'NewSecurePass456!' },
        { token: first.session.token, csrfToken: first.session.csrfToken },
      ),
    );
    expect(response.status).toBe(204);

    const { GET } = await import('@/app/api/v1/auth/me/route');
    const current = await GET(
      new Request(`${TEST_ORIGIN}/api/v1/auth/me`, {
        headers: authHeaders(first.session.token),
      }),
    );
    expect(current.status).toBe(200);
    const other = await GET(
      new Request(`${TEST_ORIGIN}/api/v1/auth/me`, {
        headers: authHeaders(second.session.token),
      }),
    );
    expect(other.status).toBe(401);

    const oldLogin = await loginUser(user.email, TEST_PASSWORD).catch((error: unknown) => error);
    expect(oldLogin).toBeInstanceOf(Error);
    const newLogin = await loginUser(user.email, 'NewSecurePass456!');
    expect(newLogin.user.id).toBe(user.id);
  });

  it('issues and consumes a one-time password reset token through the admin flow', async () => {
    const admin = await loginUser('admin@example.test');
    const role = await prisma.role.findFirstOrThrow({
      where: { organizationId, code: 'administrator' },
    });
    const target = await createTestUser(prisma, {
      organizationId,
      branchId,
      email: 'reset@example.test',
      roleId: role.id,
    });
    const { POST: requestReset } =
      await import('@/app/api/v1/admin/users/[id]/password-reset/route');
    const resetResponse = await requestReset(
      jsonRequest(
        '/api/v1/admin/users/x/password-reset',
        {},
        {
          token: admin.session.token,
          csrfToken: admin.session.csrfToken,
        },
      ),
      { params: Promise.resolve({ id: target.id }) },
    );
    expect(resetResponse.status).toBe(200);
    const resetBody = await readJsonResponse(resetResponse);
    expect(typeof resetBody.token).toBe('string');
    const resetToken = String(resetBody.token);
    expect(resetToken.length).toBeGreaterThan(20);

    const { POST: reset } = await import('@/app/api/v1/auth/reset-password/route');
    const response = await reset(
      jsonRequest('/api/v1/auth/reset-password', {
        token: resetToken,
        newPassword: 'FreshValue789!',
      }),
    );
    expect(response.status).toBe(200);

    const reused = await reset(
      jsonRequest('/api/v1/auth/reset-password', {
        token: resetToken,
        newPassword: 'OtherValue789!',
      }),
    );
    expect(reused.status).toBe(400);

    const newLogin = await loginUser(target.email, 'FreshValue789!');
    expect(newLogin.user.id).toBe(target.id);
    const audit = await prisma.auditLog.findFirst({
      where: { organizationId, action: 'auth.password_reset_requested', entityId: target.id },
    });
    expect(audit).not.toBeNull();
    expect(audit?.details ?? '').not.toContain(resetToken);
  });

  it('rejects unknown fields rather than mass-assigning them', async () => {
    const { POST } = await import('@/app/api/v1/auth/login/route');
    const response = await POST(
      jsonRequest('/api/v1/auth/login', {
        email: 'admin@example.test',
        password: TEST_PASSWORD,
        organizationId: '00000000-0000-4000-8000-000000000000',
      }),
    );
    expect(response.status).toBe(400);
    expect((await readJsonResponse(response)).error).toBe('validation_error');
  });
});
