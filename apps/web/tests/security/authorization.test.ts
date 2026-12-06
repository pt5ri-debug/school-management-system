// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PrismaClient } from '@/src/generated/prisma/client';
import { SECURITY_PERMISSION_CODES } from '@/lib/security/constants';
import {
  TEST_ORIGIN,
  authHeaders,
  createOrganization,
  createRole,
  createTestDatabase,
  createTestUser,
  formRequest,
  jsonRequest,
  loginUser,
  readJsonResponse,
  type TestDatabase,
} from './helpers';

let database: TestDatabase;
let prisma: PrismaClient;
let orgA: { organizationId: string; branchId: string; branchCode: string };
let orgB: { organizationId: string; branchId: string; branchCode: string };
let branchA2Id: string;
let adminAId: string;
let adminBId: string;
let viewerAId: string;
let branchUserId: string;
let _managerAId: string;

beforeAll(async () => {
  database = await createTestDatabase('authorization');
  prisma = database.prisma;
  orgA = await createOrganization(prisma, 'authz-a', 'A1');
  orgB = await createOrganization(prisma, 'authz-b', 'B1');
  branchA2Id = (
    await prisma.branch.create({
      data: {
        organizationId: orgA.organizationId,
        code: 'A2',
        nameEn: 'A2',
        nameAr: 'A2',
      },
    })
  ).id;

  const adminARole = await createRole(
    prisma,
    orgA.organizationId,
    'administrator',
    SECURITY_PERMISSION_CODES,
  );
  const adminBRole = await createRole(
    prisma,
    orgB.organizationId,
    'administrator',
    SECURITY_PERMISSION_CODES,
  );
  const viewerRole = await createRole(prisma, orgA.organizationId, 'viewer', [
    'security.user.view',
  ]);
  const branchUserRole = await createRole(prisma, orgA.organizationId, 'branch-user', [
    'attachment.create',
    'attachment.view',
    'security.user.view',
  ]);
  const managerRole = await createRole(prisma, orgA.organizationId, 'role-manager', [
    'security.role.manage',
    'security.user.view',
  ]);

  adminAId = (
    await createTestUser(prisma, {
      organizationId: orgA.organizationId,
      branchId: orgA.branchId,
      email: 'admin-a@example.test',
      roleId: adminARole.id,
      allBranches: true,
    })
  ).id;
  adminBId = (
    await createTestUser(prisma, {
      organizationId: orgB.organizationId,
      branchId: orgB.branchId,
      email: 'admin-b@example.test',
      roleId: adminBRole.id,
      allBranches: true,
    })
  ).id;
  viewerAId = (
    await createTestUser(prisma, {
      organizationId: orgA.organizationId,
      branchId: orgA.branchId,
      email: 'viewer@example.test',
      roleId: viewerRole.id,
    })
  ).id;
  branchUserId = (
    await createTestUser(prisma, {
      organizationId: orgA.organizationId,
      branchId: orgA.branchId,
      email: 'branch-user@example.test',
      roleId: branchUserRole.id,
    })
  ).id;
  _managerAId = (
    await createTestUser(prisma, {
      organizationId: orgA.organizationId,
      branchId: orgA.branchId,
      email: 'manager@example.test',
      roleId: managerRole.id,
    })
  ).id;
});

afterAll(async () => {
  await database.close();
});

describe('RBAC and organization/branch isolation', () => {
  it('lists only users in the current organization and never exposes password hashes', async () => {
    const session = await loginUser('viewer@example.test');
    const { GET } = await import('@/app/api/v1/admin/users/route');
    const response = await GET(
      new Request(`${TEST_ORIGIN}/api/v1/admin/users`, {
        headers: authHeaders(session.session.token),
      }),
    );
    expect(response.status).toBe(200);
    const body = await readJsonResponse(response);
    const users = body.users as Array<{ id: string; organizationId: string }>;
    expect(users.every((user) => user.organizationId === orgA.organizationId)).toBe(true);
    expect(users.some((user) => user.id === adminBId)).toBe(false);
    expect(JSON.stringify(body)).not.toContain('passwordHash');
  });

  it('denies user creation to a user with only view permission', async () => {
    const session = await loginUser('viewer@example.test');
    const { POST } = await import('@/app/api/v1/admin/users/route');
    const response = await POST(
      jsonRequest(
        '/api/v1/admin/users',
        {
          email: 'forbidden@example.test',
          nameEn: 'Forbidden',
          password: 'StrongValue123!',
        },
        { token: session.session.token, csrfToken: session.session.csrfToken },
      ),
    );
    expect(response.status).toBe(403);
  });

  it('creates a user only in the actor organization and rejects mass assignment', async () => {
    const session = await loginUser('admin-a@example.test');
    const { POST } = await import('@/app/api/v1/admin/users/route');
    const response = await POST(
      jsonRequest(
        '/api/v1/admin/users',
        {
          email: 'new-user@example.test',
          nameEn: 'New User',
          nameAr: 'مستخدم جديد',
          password: 'StrongValue123!',
          roleCodes: ['viewer'],
          branchCodes: ['A1'],
        },
        { token: session.session.token, csrfToken: session.session.csrfToken },
      ),
    );
    expect(response.status).toBe(201);
    const body = await readJsonResponse(response);
    const created = body.user as { id: string; organizationId: string };
    expect(created.organizationId).toBe(orgA.organizationId);
    const stored = await prisma.user.findUniqueOrThrow({ where: { id: created.id } });
    expect(stored.organizationId).toBe(orgA.organizationId);
    expect(stored.passwordHash).not.toBe('StrongValue123!');
    expect(JSON.stringify(body)).not.toContain('passwordHash');

    const massAssignment = await POST(
      jsonRequest(
        '/api/v1/admin/users',
        {
          email: 'mass@example.test',
          nameEn: 'Mass',
          password: 'StrongValue123!',
          organizationId: orgB.organizationId,
        },
        { token: session.session.token, csrfToken: session.session.csrfToken },
      ),
    );
    expect(massAssignment.status).toBe(400);
    expect((await readJsonResponse(massAssignment)).error).toBe('validation_error');
  });

  it('cannot update a user from another organization', async () => {
    const session = await loginUser('admin-a@example.test');
    const { PATCH } = await import('@/app/api/v1/admin/users/[id]/route');
    const response = await PATCH(
      jsonRequest(
        `/api/v1/admin/users/${adminBId}`,
        { nameEn: 'Cross tenant' },
        { method: 'PATCH', token: session.session.token, csrfToken: session.session.csrfToken },
      ),
      { params: Promise.resolve({ id: adminBId }) },
    );
    expect(response.status).toBe(404);
    const target = await prisma.user.findUniqueOrThrow({ where: { id: adminBId } });
    expect(target.nameEn).toBe('admin-b@example.test');
  });

  it('prevents granting permissions the actor does not hold', async () => {
    const session = await loginUser('manager@example.test');
    const { POST } = await import('@/app/api/v1/admin/roles/route');
    const response = await POST(
      jsonRequest(
        '/api/v1/admin/roles',
        {
          code: 'escalated',
          nameEn: 'Escalated',
          nameAr: 'مرتفع',
          permissionCodes: ['security.user.manage'],
        },
        { token: session.session.token, csrfToken: session.session.csrfToken },
      ),
    );
    expect(response.status).toBe(403);
    const allowed = await POST(
      jsonRequest(
        '/api/v1/admin/roles',
        {
          code: 'safe-viewer',
          nameEn: 'Safe Viewer',
          nameAr: 'مشاهد',
          permissionCodes: ['security.user.view'],
        },
        { token: session.session.token, csrfToken: session.session.csrfToken },
      ),
    );
    expect(allowed.status).toBe(201);
  });

  it('prevents assigning a role with permissions the actor does not hold', async () => {
    const session = await loginUser('manager@example.test');
    const { POST } = await import('@/app/api/v1/admin/users/[id]/roles/route');
    const response = await POST(
      jsonRequest(
        `/api/v1/admin/users/${viewerAId}/roles`,
        { roleCodes: ['administrator'] },
        { token: session.session.token, csrfToken: session.session.csrfToken },
      ),
      { params: Promise.resolve({ id: viewerAId }) },
    );
    expect(response.status).toBe(403);
  });

  it('prevents a user from changing their own roles', async () => {
    const session = await loginUser('admin-a@example.test');
    const { POST } = await import('@/app/api/v1/admin/users/[id]/roles/route');
    const response = await POST(
      jsonRequest(
        `/api/v1/admin/users/${adminAId}/roles`,
        { roleCodes: ['viewer'] },
        { token: session.session.token, csrfToken: session.session.csrfToken },
      ),
      { params: Promise.resolve({ id: adminAId }) },
    );
    expect(response.status).toBe(400);
  });

  it('enforces branch access for uploads and reads', async () => {
    const branchUser = await loginUser('branch-user@example.test');
    const { POST } = await import('@/app/api/v1/attachments/route');
    const { GET } = await import('@/app/api/v1/attachments/[id]/route');

    const allowedForm = new FormData();
    allowedForm.set('file', new File(['allowed branch'], 'allowed.txt', { type: 'text/plain' }));
    const allowed = await POST(
      formRequest('/api/v1/attachments', allowedForm, {
        token: branchUser.session.token,
        csrfToken: branchUser.session.csrfToken,
      }),
    );
    expect(allowed.status).toBe(201);
    const created = (await readJsonResponse(allowed)) as { id: string };

    const deniedForm = new FormData();
    deniedForm.set('branchId', branchA2Id);
    deniedForm.set('file', new File(['wrong branch'], 'wrong.txt', { type: 'text/plain' }));
    const denied = await POST(
      formRequest('/api/v1/attachments', deniedForm, {
        token: branchUser.session.token,
        csrfToken: branchUser.session.csrfToken,
      }),
    );
    expect(denied.status).toBe(403);

    const read = await GET(
      new Request(`${TEST_ORIGIN}/api/v1/attachments/${created.id}?branchId=${orgA.branchId}`, {
        headers: authHeaders(branchUser.session.token),
      }),
      { params: Promise.resolve({ id: created.id }) },
    );
    expect(read.status).toBe(200);

    const crossOrgAdmin = await loginUser('admin-b@example.test');
    const crossOrg = await GET(
      new Request(`${TEST_ORIGIN}/api/v1/attachments/${created.id}?branchId=${orgA.branchId}`, {
        headers: authHeaders(crossOrgAdmin.session.token),
      }),
      { params: Promise.resolve({ id: created.id }) },
    );
    expect(crossOrg.status).toBe(404);

    const viewer = await loginUser('viewer@example.test');
    const forbidden = await GET(
      new Request(`${TEST_ORIGIN}/api/v1/attachments/${created.id}?branchId=${orgA.branchId}`, {
        headers: authHeaders(viewer.session.token),
      }),
      { params: Promise.resolve({ id: created.id }) },
    );
    expect(forbidden.status).toBe(403);
  });

  it('rejects deactivating the current administrator', async () => {
    const session = await loginUser('admin-a@example.test');
    const { PATCH } = await import('@/app/api/v1/admin/users/[id]/route');
    const response = await PATCH(
      jsonRequest(
        `/api/v1/admin/users/${adminAId}`,
        { isActive: false },
        { method: 'PATCH', token: session.session.token, csrfToken: session.session.csrfToken },
      ),
      { params: Promise.resolve({ id: adminAId }) },
    );
    expect(response.status).toBe(400);
  });

  it('deactivating another user revokes their sessions', async () => {
    const admin = await loginUser('admin-a@example.test');
    const target = await loginUser('branch-user@example.test');
    const { PATCH } = await import('@/app/api/v1/admin/users/[id]/route');
    const response = await PATCH(
      jsonRequest(
        `/api/v1/admin/users/${branchUserId}`,
        { isActive: false },
        { method: 'PATCH', token: admin.session.token, csrfToken: admin.session.csrfToken },
      ),
      { params: Promise.resolve({ id: branchUserId }) },
    );
    expect(response.status).toBe(200);
    const { GET } = await import('@/app/api/v1/auth/me/route');
    const me = await GET(
      new Request(`${TEST_ORIGIN}/api/v1/auth/me`, {
        headers: authHeaders(target.session.token),
      }),
    );
    expect(me.status).toBe(401);
    const stored = await prisma.user.findUniqueOrThrow({ where: { id: branchUserId } });
    expect(stored.isActive).toBe(false);
  });
});
