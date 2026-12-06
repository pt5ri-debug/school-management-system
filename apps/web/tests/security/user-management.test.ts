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
let viewerAId: string;
let adminRoleId: string;
let managerRoleId: string;
let viewerRoleId: string;
let teacherProfileId: string;
let studentProfileId: string;
let guardianProfileId: string;
let orgBProfileId: string;

async function adminSession() {
  return loginUser('admin-a@example.test');
}

async function createUserViaApi(
  session: Awaited<ReturnType<typeof loginUser>>,
  body: Record<string, unknown>,
) {
  const { POST } = await import('@/app/api/v1/admin/users/route');
  return POST(
    jsonRequest('/api/v1/admin/users', body, {
      token: session.session.token,
      csrfToken: session.session.csrfToken,
    }),
  );
}

beforeAll(async () => {
  database = await createTestDatabase('user-management');
  prisma = database.prisma;
  orgA = await createOrganization(prisma, 'um-a', 'A1');
  orgB = await createOrganization(prisma, 'um-b', 'B1');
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

  adminRoleId = (
    await createRole(prisma, orgA.organizationId, 'administrator', SECURITY_PERMISSION_CODES)
  ).id;
  managerRoleId = (
    await createRole(prisma, orgA.organizationId, 'branch-manager', [
      'security.user.view',
      'security.user.create',
      'security.user.update',
      'security.user.manage',
      'security.user.lock',
      'security.user.deactivate',
      'security.role.manage',
      'security.session.manage',
      'security.audit.view',
      'security.user.profile',
      'security.role.copy',
      'branch.view',
    ])
  ).id;
  viewerRoleId = (await createRole(prisma, orgA.organizationId, 'viewer', ['security.user.view']))
    .id;
  await createRole(prisma, orgA.organizationId, 'support', ['security.user.view']);

  adminAId = (
    await createTestUser(prisma, {
      organizationId: orgA.organizationId,
      branchId: orgA.branchId,
      email: 'admin-a@example.test',
      roleId: adminRoleId,
      allBranches: true,
    })
  ).id;
  await createTestUser(prisma, {
    organizationId: orgA.organizationId,
    branchId: orgA.branchId,
    email: 'manager-a@example.test',
    roleId: managerRoleId,
  });
  viewerAId = (
    await createTestUser(prisma, {
      organizationId: orgA.organizationId,
      branchId: orgA.branchId,
      email: 'viewer-a@example.test',
      roleId: viewerRoleId,
    })
  ).id;
  await createTestUser(prisma, {
    organizationId: orgB.organizationId,
    branchId: orgB.branchId,
    email: 'admin-b@example.test',
  });

  teacherProfileId = (
    await prisma.personProfile.create({
      data: {
        organizationId: orgA.organizationId,
        branchId: orgA.branchId,
        profileType: 'TEACHER',
        referenceCode: 'T-100',
        nameEn: 'Teacher Profile',
      },
    })
  ).id;
  studentProfileId = (
    await prisma.personProfile.create({
      data: {
        organizationId: orgA.organizationId,
        branchId: orgA.branchId,
        profileType: 'STUDENT',
        referenceCode: 'S-100',
        nameEn: 'Student Profile',
      },
    })
  ).id;
  guardianProfileId = (
    await prisma.personProfile.create({
      data: {
        organizationId: orgA.organizationId,
        profileType: 'GUARDIAN',
        referenceCode: 'G-100',
        nameEn: 'Guardian Profile',
      },
    })
  ).id;
  orgBProfileId = (
    await prisma.personProfile.create({
      data: {
        organizationId: orgB.organizationId,
        profileType: 'TEACHER',
        referenceCode: 'B-T-100',
        nameEn: 'Other Org Profile',
      },
    })
  ).id;
});

afterAll(async () => {
  await database.close();
});

describe('user management administration', () => {
  it('creates an account with category, profile, default branch, and audit event', async () => {
    const session = await adminSession();
    const response = await createUserViaApi(session, {
      email: 'teacher-user@example.test',
      username: 'teacher.user',
      employeeNumber: 'EMP-100',
      nameEn: 'Teacher User',
      nameAr: 'مستخدم المعلم',
      category: 'TEACHER',
      password: 'StrongValue123!',
      mustChangePassword: true,
      roleCodes: ['support'],
      branchCodes: ['A1'],
      defaultBranchCode: 'A1',
      personProfileId: teacherProfileId,
    });
    expect(response.status).toBe(201);
    const body = await readJsonResponse(response);
    const user = body.user as Record<string, unknown>;
    expect(user.email).toBe('teacher-user@example.test');
    expect(user.username).toBe('teacher.user');
    expect(user.employeeNumber).toBe('EMP-100');
    expect(user.category).toBe('TEACHER');
    expect(user.mustChangePassword).toBe(true);
    expect((user.personProfile as { id: string }).id).toBe(teacherProfileId);
    expect((user.defaultBranch as { code: string }).code).toBe('A1');
    expect(JSON.stringify(body)).not.toContain('passwordHash');

    const stored = await prisma.user.findUniqueOrThrow({
      where: { id: user.id as string },
    });
    expect(stored.passwordHash).not.toBe('StrongValue123!');
    const audit = await prisma.auditLog.findFirst({
      where: { entityId: stored.id, action: 'security.user_created' },
    });
    expect(audit).not.toBeNull();
  });

  it('combines search, status, role, and branch filters with AND semantics', async () => {
    const session = await adminSession();
    expect(
      (
        await createUserViaApi(session, {
          email: 'filter-one@example.test',
          nameEn: 'Filter One',
          password: 'StrongValue123!',
          roleCodes: ['support'],
          branchCodes: ['A1'],
        })
      ).status,
    ).toBe(201);
    expect(
      (
        await createUserViaApi(session, {
          email: 'filter-two@example.test',
          nameEn: 'Filter Two',
          password: 'StrongValue123!',
          roleCodes: ['support'],
          branchCodes: ['A2'],
        })
      ).status,
    ).toBe(201);

    const { GET } = await import('@/app/api/v1/admin/users/route');
    const response = await GET(
      new Request(
        `${TEST_ORIGIN}/api/v1/admin/users?search=filter-&status=active&roleCode=support&branchId=${orgA.branchId}`,
        { headers: authHeaders(session.session.token) },
      ),
    );
    expect(response.status).toBe(200);
    const body = await readJsonResponse(response);
    const users = body.users as Array<{ email: string }>;
    expect(users.map((user) => user.email)).toEqual(['filter-one@example.test']);

    const paged = await GET(
      new Request(`${TEST_ORIGIN}/api/v1/admin/users?search=filter-&page=1&pageSize=1`, {
        headers: authHeaders(session.session.token),
      }),
    );
    const pagedBody = await readJsonResponse(paged);
    expect((pagedBody.pagination as { totalPages: number }).totalPages).toBe(2);
    expect((pagedBody.users as unknown[]).length).toBe(1);
  });

  it('rejects profiles from another organization and profiles already linked to a user', async () => {
    const session = await adminSession();
    const crossOrg = await createUserViaApi(session, {
      email: 'cross-profile@example.test',
      nameEn: 'Cross Profile',
      category: 'TEACHER',
      password: 'StrongValue123!',
      personProfileId: orgBProfileId,
    });
    expect(crossOrg.status).toBe(400);

    const first = await createUserViaApi(session, {
      email: 'profile-first@example.test',
      nameEn: 'Profile First',
      category: 'TEACHER',
      password: 'StrongValue123!',
      personProfileId: teacherProfileId,
    });
    expect(first.status).toBe(409);
  });

  it('prevents administrators from changing their own roles, branch access, and lock state', async () => {
    const session = await adminSession();
    const { POST: assignRoles } = await import('@/app/api/v1/admin/users/[id]/roles/route');
    const rolesResponse = await assignRoles(
      jsonRequest(
        `/api/v1/admin/users/${adminAId}/roles`,
        { roleCodes: [] },
        { token: session.session.token, csrfToken: session.session.csrfToken },
      ),
      { params: Promise.resolve({ id: adminAId }) },
    );
    expect(rolesResponse.status).toBe(400);

    const { POST: assignBranches } = await import('@/app/api/v1/admin/users/[id]/branches/route');
    const branchesResponse = await assignBranches(
      jsonRequest(
        `/api/v1/admin/users/${adminAId}/branches`,
        { branchCodes: ['A1'], allBranches: true },
        { token: session.session.token, csrfToken: session.session.csrfToken },
      ),
      { params: Promise.resolve({ id: adminAId }) },
    );
    expect(branchesResponse.status).toBe(400);

    const { POST: lock } = await import('@/app/api/v1/admin/users/[id]/lock/route');
    const lockResponse = await lock(
      jsonRequest(
        `/api/v1/admin/users/${adminAId}/lock`,
        { reason: 'self lock attempt' },
        { token: session.session.token, csrfToken: session.session.csrfToken },
      ),
      { params: Promise.resolve({ id: adminAId }) },
    );
    expect(lockResponse.status).toBe(400);
  });

  it('prevents a branch manager from granting permissions beyond their scope', async () => {
    const session = await loginUser('manager-a@example.test');
    const response = await createUserViaApi(session, {
      email: 'escalation@example.test',
      nameEn: 'Escalation Attempt',
      password: 'StrongValue123!',
      roleCodes: ['administrator'],
    });
    expect(response.status).toBe(403);

    const branchEscape = await createUserViaApi(session, {
      email: 'branch-escape@example.test',
      nameEn: 'Branch Escape',
      password: 'StrongValue123!',
      branchCodes: ['A2'],
    });
    expect(branchEscape.status).toBe(403);
  });

  it('limits a branch manager to accounts in the manager branch', async () => {
    const branchTwoUser = await prisma.user.findUniqueOrThrow({
      where: { email: 'filter-two@example.test' },
    });
    const manager = await loginUser('manager-a@example.test');
    const { GET } = await import('@/app/api/v1/admin/users/route');
    const listResponse = await GET(
      new Request(`${TEST_ORIGIN}/api/v1/admin/users?search=filter-`, {
        headers: authHeaders(manager.session.token),
      }),
    );
    expect(listResponse.status).toBe(200);
    const listBody = await readJsonResponse(listResponse);
    const visible = listBody.users as Array<{ id: string; email: string }>;
    expect(visible.some((user) => user.id === branchTwoUser.id)).toBe(false);

    const { GET: detail } = await import('@/app/api/v1/admin/users/[id]/route');
    const detailResponse = await detail(
      new Request(`${TEST_ORIGIN}/api/v1/admin/users/${branchTwoUser.id}`, {
        headers: authHeaders(manager.session.token),
      }),
      { params: Promise.resolve({ id: branchTwoUser.id }) },
    );
    expect(detailResponse.status).toBe(404);

    const { POST: reset } = await import('@/app/api/v1/admin/users/[id]/password-reset/route');
    const resetResponse = await reset(
      jsonRequest(`/api/v1/admin/users/${branchTwoUser.id}/password-reset`, undefined, {
        token: manager.session.token,
        csrfToken: manager.session.csrfToken,
      }),
      { params: Promise.resolve({ id: branchTwoUser.id }) },
    );
    expect(resetResponse.status).toBe(404);

    const allowed = await createUserViaApi(manager, {
      email: 'manager-created@example.test',
      nameEn: 'Manager Created',
      password: 'StrongValue123!',
      branchCodes: ['A1'],
    });
    expect(allowed.status).toBe(201);
  });

  it('deactivating an account revokes active sessions', async () => {
    const viewerSession = await loginUser('viewer-a@example.test');
    const admin = await adminSession();
    const { PATCH } = await import('@/app/api/v1/admin/users/[id]/route');
    const response = await PATCH(
      jsonRequest(
        `/api/v1/admin/users/${viewerAId}`,
        { isActive: false },
        { method: 'PATCH', token: admin.session.token, csrfToken: admin.session.csrfToken },
      ),
      { params: Promise.resolve({ id: viewerAId }) },
    );
    expect(response.status).toBe(200);

    const { GET: me } = await import('@/app/api/v1/auth/me/route');
    const meResponse = await me(
      new Request(`${TEST_ORIGIN}/api/v1/auth/me`, {
        headers: authHeaders(viewerSession.session.token),
      }),
    );
    expect(meResponse.status).toBe(401);
  });

  it('locks and unlocks an account through the administration API', async () => {
    const admin = await adminSession();
    const target = await createUserViaApi(admin, {
      email: 'lock-target@example.test',
      nameEn: 'Lock Target',
      password: 'StrongValue123!',
    });
    const targetId = ((await readJsonResponse(target)).user as { id: string }).id;
    await loginUser('lock-target@example.test', 'StrongValue123!');

    const { POST: lock } = await import('@/app/api/v1/admin/users/[id]/lock/route');
    const locked = await lock(
      jsonRequest(
        `/api/v1/admin/users/${targetId}/lock`,
        { reason: 'administrative review' },
        { token: admin.session.token, csrfToken: admin.session.csrfToken },
      ),
      { params: Promise.resolve({ id: targetId }) },
    );
    expect(locked.status).toBe(200);

    await expect(loginUser('lock-target@example.test')).rejects.toMatchObject({ status: 401 });

    const { DELETE: unlock } = await import('@/app/api/v1/admin/users/[id]/lock/route');
    const unlocked = await unlock(
      jsonRequest(`/api/v1/admin/users/${targetId}/lock`, undefined, {
        method: 'DELETE',
        token: admin.session.token,
        csrfToken: admin.session.csrfToken,
      }),
      { params: Promise.resolve({ id: targetId }) },
    );
    expect(unlocked.status).toBe(200);
    const session = await loginUser('lock-target@example.test', 'StrongValue123!');
    expect(session.session.token.length).toBeGreaterThan(20);
  });

  it('issues a reset token and requires the temporary password to be changed', async () => {
    const admin = await adminSession();
    const target = await createUserViaApi(admin, {
      email: 'reset-target@example.test',
      nameEn: 'Reset Target',
      password: 'StrongValue123!',
    });
    const targetId = ((await readJsonResponse(target)).user as { id: string }).id;
    const { POST: issueReset } = await import('@/app/api/v1/admin/users/[id]/password-reset/route');
    const issueResponse = await issueReset(
      jsonRequest(`/api/v1/admin/users/${targetId}/password-reset`, undefined, {
        token: admin.session.token,
        csrfToken: admin.session.csrfToken,
      }),
      { params: Promise.resolve({ id: targetId }) },
    );
    expect(issueResponse.status).toBe(200);
    const issueBody = await readJsonResponse(issueResponse);
    const token = issueBody.token as string;
    expect(token.length).toBeGreaterThan(20);

    const { POST: reset } = await import('@/app/api/v1/auth/reset-password/route');
    const resetResponse = await reset(
      jsonRequest('/api/v1/auth/reset-password', {
        token,
        newPassword: 'ResetPassword123!',
      }),
    );
    expect(resetResponse.status).toBe(200);

    const session = await loginUser('reset-target@example.test', 'ResetPassword123!');
    const { GET: users } = await import('@/app/api/v1/admin/users/route');
    const blocked = await users(
      new Request(`${TEST_ORIGIN}/api/v1/admin/users`, {
        headers: authHeaders(session.session.token),
      }),
    );
    expect(blocked.status).toBe(403);

    const { POST: changePassword } = await import('@/app/api/v1/auth/password/route');
    const changed = await changePassword(
      jsonRequest(
        '/api/v1/auth/password',
        { currentPassword: 'ResetPassword123!', newPassword: 'FinalPassword123!' },
        { token: session.session.token, csrfToken: session.session.csrfToken },
      ),
    );
    expect(changed.status).toBe(204);
  });

  it('links and unlinks guardian and student profiles with type enforcement', async () => {
    const admin = await adminSession();
    const { POST: link } = await import('@/app/api/v1/admin/profiles/[id]/students/route');
    const linkResponse = await link(
      jsonRequest(
        `/api/v1/admin/profiles/${guardianProfileId}/students`,
        { studentProfileId, relationship: 'parent' },
        { token: admin.session.token, csrfToken: admin.session.csrfToken },
      ),
      { params: Promise.resolve({ id: guardianProfileId }) },
    );
    expect(linkResponse.status).toBe(201);

    const duplicate = await link(
      jsonRequest(
        `/api/v1/admin/profiles/${guardianProfileId}/students`,
        { studentProfileId },
        { token: admin.session.token, csrfToken: admin.session.csrfToken },
      ),
      { params: Promise.resolve({ id: guardianProfileId }) },
    );
    expect(duplicate.status).toBe(409);

    const wrongType = await link(
      jsonRequest(
        `/api/v1/admin/profiles/${teacherProfileId}/students`,
        { studentProfileId },
        { token: admin.session.token, csrfToken: admin.session.csrfToken },
      ),
      { params: Promise.resolve({ id: teacherProfileId }) },
    );
    expect(wrongType.status).toBe(400);

    const { DELETE: unlink } = await import('@/app/api/v1/admin/profiles/[id]/students/route');
    const unlinkResponse = await unlink(
      jsonRequest(
        `/api/v1/admin/profiles/${guardianProfileId}/students`,
        { studentProfileId },
        { method: 'DELETE', token: admin.session.token, csrfToken: admin.session.csrfToken },
      ),
      { params: Promise.resolve({ id: guardianProfileId }) },
    );
    expect(unlinkResponse.status).toBe(200);
  });

  it('returns dashboard counts and organization-scoped audit results', async () => {
    const admin = await adminSession();
    const { GET: dashboard } = await import('@/app/api/v1/admin/dashboard/route');
    const dashboardResponse = await dashboard(
      new Request(`${TEST_ORIGIN}/api/v1/admin/dashboard`, {
        headers: authHeaders(admin.session.token),
      }),
    );
    expect(dashboardResponse.status).toBe(200);
    const dashboardBody = await readJsonResponse(dashboardResponse);
    const counts = dashboardBody.dashboard as { counts: { total: number } };
    expect(counts.counts.total).toBeGreaterThan(0);

    const { GET: audit } = await import('@/app/api/v1/admin/audit/route');
    const auditResponse = await audit(
      new Request(`${TEST_ORIGIN}/api/v1/admin/audit?search=security.user`, {
        headers: authHeaders(admin.session.token),
      }),
    );
    expect(auditResponse.status).toBe(200);
    const auditBody = await readJsonResponse(auditResponse);
    const events = auditBody.events as Array<{ action: string }>;
    expect(events.length).toBeGreaterThan(0);
    expect(events.some((event) => event.action.startsWith('security.user'))).toBe(true);
  });

  it('copies a role and deactivates the copy', async () => {
    const admin = await adminSession();
    const { POST: copy } = await import('@/app/api/v1/admin/roles/[id]/copy/route');
    const copyResponse = await copy(
      jsonRequest(
        `/api/v1/admin/roles/${viewerRoleId}/copy`,
        {
          code: 'viewer-copy',
          nameEn: 'Viewer Copy',
          nameAr: 'نسخة المشاهد',
          description: 'Copied for review',
        },
        { token: admin.session.token, csrfToken: admin.session.csrfToken },
      ),
      { params: Promise.resolve({ id: viewerRoleId }) },
    );
    expect(copyResponse.status).toBe(201);
    const copied = (await readJsonResponse(copyResponse)).role as { id: string; code: string };

    const { PATCH: status } = await import('@/app/api/v1/admin/roles/[id]/status/route');
    const statusResponse = await status(
      jsonRequest(
        `/api/v1/admin/roles/${copied.id}/status`,
        { isActive: false },
        { method: 'PATCH', token: admin.session.token, csrfToken: admin.session.csrfToken },
      ),
      { params: Promise.resolve({ id: copied.id }) },
    );
    expect(statusResponse.status).toBe(200);
    expect(((await readJsonResponse(statusResponse)).role as { isActive: boolean }).isActive).toBe(
      false,
    );
  });

  it('keeps organization isolation for branch access and sessions', async () => {
    const admin = await adminSession();
    const { GET: sessions } = await import('@/app/api/v1/admin/sessions/route');
    const response = await sessions(
      new Request(`${TEST_ORIGIN}/api/v1/admin/sessions`, {
        headers: authHeaders(admin.session.token),
      }),
    );
    expect(response.status).toBe(200);
    const body = await readJsonResponse(response);
    const rows = body.sessions as Array<{ user: { email: string } }>;
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.some((row) => row.user.email === 'admin-b@example.test')).toBe(false);

    const { GET: branches } = await import('@/app/api/v1/admin/branches/route');
    const branchResponse = await branches(
      new Request(`${TEST_ORIGIN}/api/v1/admin/branches`, {
        headers: authHeaders(admin.session.token),
      }),
    );
    expect(branchResponse.status).toBe(200);
    const branchBody = await readJsonResponse(branchResponse);
    const branchRows = branchBody.branches as Array<{ id: string; code: string }>;
    expect(branchRows.some((row) => row.id === branchA2Id)).toBe(true);
    expect(branchRows.some((row) => row.code === 'B1')).toBe(false);
  });
});
