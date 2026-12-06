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
  loginUser,
  readJsonResponse,
  type TestDatabase,
} from './helpers';

let database: TestDatabase;
let prisma: PrismaClient;
let organizationId: string;
let branchId: string;
let roleId: string;

beforeAll(async () => {
  database = await createTestDatabase('hardening');
  prisma = database.prisma;
  const organization = await createOrganization(prisma, 'hardening-school');
  organizationId = organization.organizationId;
  branchId = organization.branchId;
  const role = await createRole(prisma, organizationId, 'administrator', SECURITY_PERMISSION_CODES);
  roleId = role.id;
});

afterAll(async () => {
  await database.close();
});

describe('password, session and audit hardening', () => {
  it('hashes passwords with Argon2id, unique salts, and never stores plaintext', async () => {
    const { hashPassword, verifyPassword, validatePassword } =
      await import('@/lib/security/password');
    const first = await hashPassword(TEST_PASSWORD);
    const second = await hashPassword(TEST_PASSWORD);
    expect(first).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    expect(first).not.toBe(TEST_PASSWORD);
    expect(first).not.toBe(second);
    expect(await verifyPassword(first, TEST_PASSWORD)).toBe(true);
    expect(await verifyPassword(first, 'WrongPassword123!')).toBe(false);
    expect(validatePassword('short')).not.toHaveLength(0);
    expect(validatePassword('TestPassword123!', { email: 'test@example.test' })).not.toHaveLength(
      0,
    );
    expect(validatePassword('StrongValue123!')).toHaveLength(0);
  });

  it('rejects malformed user emails and session hashes at the database boundary', async () => {
    await expect(
      prisma.user.create({
        data: {
          organizationId,
          email: 'UPPER@example.test',
          nameEn: 'Upper',
          passwordHash: '$argon2id$v=19$m=19456,t=2,p=1$placeholder$placeholder',
        },
      }),
    ).rejects.toThrow();
    const user = await createTestUser(prisma, {
      organizationId,
      branchId,
      email: 'boundary@example.test',
      roleId,
    });
    await expect(
      prisma.session.create({
        data: {
          organizationId,
          userId: user.id,
          tokenHash: 'short',
          csrfTokenHash: 'a'.repeat(64),
          idleExpiresAt: new Date(Date.now() + 60_000),
          absoluteExpiresAt: new Date(Date.now() + 120_000),
        },
      }),
    ).rejects.toThrow();
  });

  it('makes login attempts append-only', async () => {
    const attempt = await prisma.loginAttempt.create({
      data: {
        organizationId,
        email: 'append@example.test',
        success: false,
        failureReason: 'invalid_credentials',
      },
    });
    await expect(
      prisma.loginAttempt.update({ where: { id: attempt.id }, data: { success: true } }),
    ).rejects.toThrow();
    await expect(prisma.loginAttempt.delete({ where: { id: attempt.id } })).rejects.toThrow();
  });

  it('rejects an inactive account with the same generic login response', async () => {
    const user = await createTestUser(prisma, {
      organizationId,
      branchId,
      email: 'inactive@example.test',
      roleId,
      isActive: false,
    });
    const { POST } = await import('@/app/api/v1/auth/login/route');
    const response = await POST(
      new Request(`${TEST_ORIGIN}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: TEST_ORIGIN },
        body: JSON.stringify({ email: user.email, password: TEST_PASSWORD }),
      }),
    );
    expect(response.status).toBe(401);
    const body = await readJsonResponse(response);
    expect(body).toEqual({ error: 'invalid_credentials', message: 'Unable to sign in' });
    expect(await prisma.session.count({ where: { userId: user.id } })).toBe(0);
    const attempt = await prisma.loginAttempt.findFirst({
      where: { userId: user.id, success: false, failureReason: 'account_disabled' },
    });
    expect(attempt).not.toBeNull();
  });

  it('rejects an expired absolute session', async () => {
    const user = await createTestUser(prisma, {
      organizationId,
      branchId,
      email: 'absolute@example.test',
      roleId,
    });
    const session = await loginUser(user.email);
    const tokenHash = (await import('@/lib/security/tokens')).hashToken(session.session.token);
    await prisma.session.update({
      where: { tokenHash },
      data: {
        idleExpiresAt: new Date(Date.now() - 120_000),
        absoluteExpiresAt: new Date(Date.now() - 60_000),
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
    expect(stored.revokedReason).toBe('expired');
  });

  it('stores only hashes of session and reset tokens', async () => {
    const user = await createTestUser(prisma, {
      organizationId,
      branchId,
      email: 'hashes@example.test',
      roleId,
    });
    const session = await loginUser(user.email);
    const sessionHash = (await import('@/lib/security/tokens')).hashToken(session.session.token);
    const stored = await prisma.session.findUniqueOrThrow({ where: { tokenHash: sessionHash } });
    expect(stored.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(stored.csrfTokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(JSON.stringify(stored)).not.toContain(session.session.token);
    expect(JSON.stringify(stored)).not.toContain(session.session.csrfToken);

    const { requestPasswordReset } = await import('@/lib/security/auth');
    const context = await loginUser('hardening-admin@example.test').catch(() => null);
    if (!context) {
      await createTestUser(prisma, {
        organizationId,
        branchId,
        email: 'hardening-admin@example.test',
        roleId,
        allBranches: true,
      });
    }
    const adminContext = await loginUser('hardening-admin@example.test');
    const { loadSessionByToken } = await import('@/lib/security/session');
    const adminAuth = await loadSessionByToken(adminContext.session.token);
    expect(adminAuth).not.toBeNull();
    if (!adminAuth) throw new Error('Admin session missing');
    const reset = await requestPasswordReset(adminAuth, user.id);
    const resetRecord = await prisma.passwordResetToken.findFirstOrThrow({
      where: { userId: user.id },
    });
    expect(resetRecord.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(resetRecord.tokenHash).not.toBe(reset.token);
    expect(JSON.stringify(resetRecord)).not.toContain(reset.token);
  });
});
