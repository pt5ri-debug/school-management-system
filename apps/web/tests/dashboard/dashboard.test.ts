// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PrismaClient } from '@/src/generated/prisma/client';
import type { AuthContext } from '@/lib/security/session';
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
const ownerEmail = 'owner@example.com';
const financeEmail = 'finance@example.com';
const studentEmail = 'student@example.com';
const userAdminEmail = 'user-admin@example.com';
const branchBUserEmail = 'branchb-user@example.com';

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

async function createStudent(nameEn: string, studentNumber: string, branchId: string) {
  const profile = await prisma.personProfile.create({
    data: {
      organizationId,
      branchId,
      profileType: 'STUDENT',
      referenceCode: `PROFILE-${studentNumber}`,
      nameEn,
      nameAr: nameEn,
    },
  });
  return prisma.student.create({
    data: {
      organizationId,
      branchId,
      personProfileId: profile.id,
      studentNumber,
      dateOfBirth: new Date('2014-04-12T00:00:00.000Z'),
      gender: 'MALE',
      createdBy: (
        await prisma.user.findFirstOrThrow({
          where: { organizationId, email: ownerEmail },
        })
      ).id,
    },
  });
}

beforeAll(async () => {
  database = await createTestDatabase('dashboard');
  prisma = database.prisma;
  const organization = await createOrganization(prisma, 'dashboard-test', 'D1');
  organizationId = organization.organizationId;
  branchAId = organization.branchId;
  const branchB = await prisma.branch.create({
    data: {
      organizationId,
      code: 'D2',
      nameEn: 'Dashboard branch B',
      nameAr: 'فرع لوحة التحكم ب',
    },
  });
  branchBId = branchB.id;

  const ownerRole = await createRole(prisma, organizationId, 'owner', [
    'reporting.dashboard.view',
    'reporting.finance.view',
    'reporting.hr.view',
    'security.user.view',
  ]);
  const financeRole = await createRole(prisma, organizationId, 'finance-viewer', [
    'finance.invoice.view',
    'finance.dashboard.view',
    'reporting.dashboard.view',
    'reporting.finance.view',
  ]);
  const studentRole = await createRole(prisma, organizationId, 'student-viewer', [
    'student.profile.view',
  ]);
  const userAdminRole = await createRole(prisma, organizationId, 'user-viewer', [
    'security.user.view',
  ]);
  await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: ownerEmail,
    roleId: ownerRole.id,
    allBranches: true,
  });
  await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: financeEmail,
    roleId: financeRole.id,
  });
  await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: studentEmail,
    roleId: studentRole.id,
  });
  await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: userAdminEmail,
    roleId: userAdminRole.id,
  });
  await createTestUser(prisma, {
    organizationId,
    branchId: branchBId,
    email: branchBUserEmail,
  });

  await createStudent('Alpha Student', 'D-001', branchAId);
  await createStudent('CrossBranch Student', 'D-002', branchBId);
});

afterAll(async () => {
  await database.close();
});

describe('role-based dashboard and workspaces', () => {
  it('returns only permitted widgets and hides owner from a branch-limited user', async () => {
    const { accessibleWidgets } = await import('@/lib/dashboard/preferences');
    const finance = await contextFor(financeEmail);
    const owner = await contextFor(ownerEmail);
    expect(accessibleWidgets(finance)).toContain('finance');
    expect(accessibleWidgets(finance)).not.toContain('owner');
    expect(accessibleWidgets(owner)).toContain('owner');
    expect(accessibleWidgets(owner)).toContain('system');
  });

  it('persists personalization and rejects a branch the user cannot access', async () => {
    const session = await loginUser(financeEmail);
    const context = await contextFor(financeEmail);
    expect(context.allBranches).toBe(false);
    expect([...context.branchIds]).toEqual([branchAId]);
    const route = await import('@/app/api/v1/admin/dashboard/preferences/route');
    const getResponse = await route.GET(
      new Request(`${TEST_ORIGIN}/api/v1/admin/dashboard/preferences`, {
        headers: authHeaders(session.session.token),
      }),
    );
    expect(getResponse.status).toBe(200);

    const saveResponse = await route.POST(
      jsonRequest(
        '/api/v1/admin/dashboard/preferences',
        { widgets: ['finance'], order: ['finance'], defaultBranchId: branchAId },
        { token: session.session.token, csrfToken: session.session.csrfToken },
      ),
    );
    expect(saveResponse.status).toBe(200);
    const body = (await saveResponse.json()) as {
      preferences: { widgets: string[]; defaultBranchId: string };
    };
    expect(body.preferences.widgets).toEqual(['finance']);
    expect(body.preferences.defaultBranchId).toBe(branchAId);

    const forbiddenResponse = await route.POST(
      jsonRequest(
        '/api/v1/admin/dashboard/preferences',
        { widgets: ['finance'], order: ['finance'], defaultBranchId: branchBId },
        { token: session.session.token, csrfToken: session.session.csrfToken },
      ),
    );
    expect(forbiddenResponse.status).toBe(403);
  });

  it('builds a finance workspace only from the accessible branch', async () => {
    const context = await contextFor(financeEmail);
    const { getWorkspaceSnapshot } = await import('@/lib/dashboard/workspaces');
    const snapshot = await getWorkspaceSnapshot(context, 'finance');
    expect(snapshot.branchIds).toEqual([branchAId]);
    expect(snapshot.currencyCode).toBe('USD');
    expect(snapshot.metrics.find((metric) => metric.key === 'invoices.outstanding')?.value).toBe(0);
  });

  it('denies the owner portal to a branch-limited user', async () => {
    const context = await contextFor(financeEmail);
    const { getOwnerPortal } = await import('@/lib/dashboard/owner');
    await expect(getOwnerPortal(context)).rejects.toMatchObject({ status: 403 });
  });

  it('aggregates owner cards for all authorized branches', async () => {
    const context = await contextFor(ownerEmail);
    const { getOwnerPortal } = await import('@/lib/dashboard/owner');
    const portal = await getOwnerPortal(context);
    expect(portal.scope.branchIds.sort()).toEqual([branchAId, branchBId].sort());
    expect(portal.executive.cards.find((card) => card.key === 'students.active')?.value).toBe(2);
    expect(portal.branches).toHaveLength(2);
    expect(portal.branches.reduce((total, branch) => total + branch.students, 0)).toBe(2);
  });

  it('does not leak cross-branch students through global search', async () => {
    const context = await contextFor(studentEmail);
    const { getGlobalSearch } = await import('@/lib/dashboard/search');
    const visible = await getGlobalSearch(context, 'Alpha');
    expect(visible.groups.flatMap((group) => group.items)).toHaveLength(1);
    const hidden = await getGlobalSearch(context, 'CrossBranch');
    expect(hidden.groups.flatMap((group) => group.items)).toHaveLength(0);
  });

  it('scopes user-account search to the actor branches', async () => {
    const context = await contextFor(userAdminEmail);
    const { getGlobalSearch } = await import('@/lib/dashboard/search');
    const hidden = await getGlobalSearch(context, 'branchb-user');
    expect(hidden.groups.flatMap((group) => group.items)).toHaveLength(0);
    const visible = await getGlobalSearch(context, 'user-admin');
    expect(visible.groups.flatMap((group) => group.items)).toHaveLength(1);
  });

  it('denies a workspace the user has no permission for', async () => {
    const context = await contextFor(studentEmail);
    const { getWorkspaceSnapshot } = await import('@/lib/dashboard/workspaces');
    await expect(getWorkspaceSnapshot(context, 'finance')).rejects.toMatchObject({ status: 403 });
  });
});
