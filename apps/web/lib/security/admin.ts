import 'server-only';
import type { Prisma } from '@/src/generated/prisma/client';
import {
  isProfileType,
  isUserCategory,
  profileTypesForCategory,
  type ProfileType,
  type UserCategory,
} from '@sms/shared';
import { prisma } from '../db';
import { recordAuditEvent } from '../audit';
import { withSqliteRetry } from '../sqlite-retry';
import { normalizeEmail } from './auth';
import { SECURITY_AUDIT_ACTIONS, type PermissionAction } from './constants';
import {
  assertBranchAccess,
  assertCanGrantPermissions,
  assertCanManageAllBranches,
  hasPermission,
} from './authorization';
import { SecurityError } from './errors';
import { assertPasswordPolicy, hashPassword } from './password';
import type { AuthContext } from './session';
import { listSessionsForUser, revokeSessionById, revokeUserSessions } from './session';

export interface AdminUserView {
  id: string;
  organizationId: string;
  email: string;
  username: string | null;
  employeeNumber: string | null;
  nameEn: string;
  nameAr: string | null;
  category: UserCategory;
  isActive: boolean;
  isLocked: boolean;
  lockedReason: string | null;
  lockedAt: string | null;
  mustChangePassword: boolean;
  allBranches: boolean;
  defaultBranchId: string | null;
  defaultBranch: { id: string; code: string; nameEn: string; nameAr: string } | null;
  personProfileId: string | null;
  personProfile: {
    id: string;
    profileType: ProfileType;
    referenceCode: string;
    nameEn: string;
    nameAr: string | null;
  } | null;
  roles: Array<{ id: string; code: string; nameEn: string; nameAr: string }>;
  branches: Array<{ id: string; code: string; nameEn: string; nameAr: string }>;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface AdminRoleView {
  id: string;
  code: string;
  nameEn: string;
  nameAr: string;
  description: string | null;
  isSystem: boolean;
  isActive: boolean;
  userCount: number;
  permissionCodes: string[];
}

export interface AdminBranchView {
  id: string;
  code: string;
  nameEn: string;
  nameAr: string;
  isActive: boolean;
}

export interface AdminPermissionView {
  code: string;
  module: string;
  action: PermissionAction;
  scope: 'organization' | 'branch';
  nameEn: string;
  nameAr: string;
  description: string | null;
}

export interface AdminAuditView {
  id: string;
  action: string;
  actorType: string | null;
  actorId: string | null;
  entityType: string;
  entityId: string | null;
  branchId: string | null;
  details: string | null;
  createdAt: string;
}

export interface AdminSessionView {
  id: string;
  createdAt: string;
  lastSeenAt: string;
  idleExpiresAt: string;
  absoluteExpiresAt: string;
  revokedAt: string | null;
  ipAddress: string | null;
  userAgent: string | null;
}
export interface AdminUserQuery {
  search?: string;
  roleCode?: string;
  branchId?: string;
  status?: 'all' | 'active' | 'inactive' | 'locked';
  page?: number;
  pageSize?: number;
  sort?: 'name' | 'email' | 'created' | 'lastLogin' | 'category';
  direction?: 'asc' | 'desc';
}

export interface AdminUserPage {
  items: AdminUserView[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface AdminDashboard {
  counts: { total: number; active: number; inactive: number; locked: number };
  usersByRole: Array<{ code: string; nameEn: string; nameAr: string; count: number }>;
  usersByBranch: Array<{ id: string; code: string; nameEn: string; nameAr: string; count: number }>;
  allBranchesUsers: number;
  recentUsers: AdminUserView[];
  recentAudit: AdminAuditView[];
}

export interface AdminSessionWithUser extends AdminSessionView {
  user: { id: string; email: string; nameEn: string; nameAr: string | null };
}

export interface AdminProfileView {
  id: string;
  organizationId: string;
  branchId: string | null;
  profileType: ProfileType;
  referenceCode: string;
  nameEn: string;
  nameAr: string | null;
  isActive: boolean;
  linkedUserId: string | null;
  guardianStudentLinks: Array<{
    studentProfileId: string;
    studentNameEn: string;
    relationship: string | null;
  }>;
}

function requirePermissionForService(context: AuthContext, permission: string): void {
  if (!hasPermission(context, permission)) {
    throw new SecurityError(403, 'forbidden', 'You are not authorized to perform this action');
  }
}

function userInclude() {
  return {
    roles: { include: { role: true } },
    branchAccess: { include: { branch: true } },
    defaultBranch: true,
    personProfile: true,
  } satisfies Prisma.UserInclude;
}

type UserWithRolesAndBranches = Prisma.UserGetPayload<{ include: ReturnType<typeof userInclude> }>;

function serializeUser(user: UserWithRolesAndBranches): AdminUserView {
  return {
    id: user.id,
    organizationId: user.organizationId,
    email: user.email,
    username: user.username,
    employeeNumber: user.employeeNumber,
    nameEn: user.nameEn,
    nameAr: user.nameAr,
    category: user.category as UserCategory,
    isActive: user.isActive,
    isLocked: user.isLocked,
    lockedReason: user.lockedReason,
    lockedAt: user.lockedAt?.toISOString() ?? null,
    mustChangePassword: user.mustChangePassword,
    allBranches: user.allBranches,
    defaultBranchId: user.defaultBranchId,
    personProfileId: user.personProfileId,
    defaultBranch: user.defaultBranch
      ? {
          id: user.defaultBranch.id,
          code: user.defaultBranch.code,
          nameEn: user.defaultBranch.nameEn,
          nameAr: user.defaultBranch.nameAr,
        }
      : null,
    personProfile: user.personProfile
      ? {
          id: user.personProfile.id,
          profileType: user.personProfile.profileType as ProfileType,
          referenceCode: user.personProfile.referenceCode,
          nameEn: user.personProfile.nameEn,
          nameAr: user.personProfile.nameAr,
        }
      : null,
    roles: user.roles.map((userRole) => ({
      id: userRole.role.id,
      code: userRole.role.code,
      nameEn: userRole.role.nameEn,
      nameAr: userRole.role.nameAr,
    })),
    branches: user.branchAccess.map((access) => ({
      id: access.branch.id,
      code: access.branch.code,
      nameEn: access.branch.nameEn,
      nameAr: access.branch.nameAr,
    })),
    lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
    createdAt: user.createdAt.toISOString(),
  };
}

export async function listUsers(context: AuthContext): Promise<AdminUserView[]> {
  requirePermissionForService(context, 'security.user.view');
  const users = await withSqliteRetry(() =>
    prisma.user.findMany({
      where: { organizationId: context.user.organizationId, ...visibleUserWhere(context) },
      include: userInclude(),
      orderBy: { createdAt: 'asc' },
    }),
  );
  return users.map(serializeUser);
}

export async function listUsersPage(
  context: AuthContext,
  query: AdminUserQuery = {},
): Promise<AdminUserPage> {
  requirePermissionForService(context, 'security.user.view');
  const page = Math.max(1, query.page ?? 1);
  const pageSize = Math.min(Math.max(query.pageSize ?? 25, 1), 100);
  const search = query.search?.trim();
  const status = query.status ?? 'all';
  const now = new Date();
  const filters: Prisma.UserWhereInput[] = [];
  if (!context.allBranches) filters.push(visibleUserWhere(context));
  if (search) {
    filters.push({
      OR: [
        { email: { contains: search } },
        { username: { contains: search } },
        { employeeNumber: { contains: search } },
        { nameEn: { contains: search } },
        { nameAr: { contains: search } },
        { id: { contains: search } },
      ],
    });
  }
  if (query.roleCode) {
    filters.push({ roles: { some: { role: { code: query.roleCode } } } });
  }
  if (query.branchId) {
    filters.push({
      OR: [{ allBranches: true }, { branchAccess: { some: { branchId: query.branchId } } }],
    });
  }
  if (status === 'active') {
    filters.push({
      isActive: true,
      isLocked: false,
      OR: [{ lockedUntil: null }, { lockedUntil: { lte: now } }],
    });
  } else if (status === 'inactive') {
    filters.push({ isActive: false });
  } else if (status === 'locked') {
    filters.push({ OR: [{ isLocked: true }, { lockedUntil: { gt: now } }] });
  }
  const where: Prisma.UserWhereInput = {
    organizationId: context.user.organizationId,
    ...(filters.length > 0 ? { AND: filters } : {}),
  };
  const orderBy: Prisma.UserOrderByWithRelationInput =
    query.sort === 'email'
      ? { email: query.direction ?? 'asc' }
      : query.sort === 'created'
        ? { createdAt: query.direction ?? 'desc' }
        : query.sort === 'lastLogin'
          ? { lastLoginAt: query.direction ?? 'desc' }
          : query.sort === 'category'
            ? { category: query.direction ?? 'asc' }
            : { nameEn: query.direction ?? 'asc' };

  const [rows, total] = await Promise.all([
    withSqliteRetry(() =>
      prisma.user.findMany({
        where,
        include: userInclude(),
        orderBy,
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ),
    withSqliteRetry(() => prisma.user.count({ where })),
  ]);
  return {
    items: rows.map(serializeUser),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function getDashboard(context: AuthContext): Promise<AdminDashboard> {
  requirePermissionForService(context, 'security.user.view');
  const organizationId = context.user.organizationId;
  const userScope = visibleUserWhere(context);
  const now = new Date();
  const [
    total,
    active,
    inactive,
    locked,
    roleRows,
    branchRows,
    allBranchesUsers,
    recentUsers,
    auditRows,
  ] = await Promise.all([
    withSqliteRetry(() => prisma.user.count({ where: { organizationId, ...userScope } })),
    withSqliteRetry(() =>
      prisma.user.count({
        where: {
          organizationId,
          AND: [
            userScope,
            {
              isActive: true,
              isLocked: false,
              OR: [{ lockedUntil: null }, { lockedUntil: { lte: now } }],
            },
          ],
        },
      }),
    ),
    withSqliteRetry(() =>
      prisma.user.count({ where: { organizationId, ...userScope, isActive: false } }),
    ),
    withSqliteRetry(() =>
      prisma.user.count({
        where: {
          organizationId,
          AND: [userScope, { OR: [{ isLocked: true }, { lockedUntil: { gt: now } }] }],
        },
      }),
    ),
    withSqliteRetry(() =>
      prisma.role.findMany({
        where: { organizationId },
        orderBy: { code: 'asc' },
      }),
    ),
    withSqliteRetry(() =>
      prisma.branch.findMany({
        where: {
          organizationId,
          ...(context.allBranches ? {} : { id: { in: [...context.branchIds] } }),
        },
        include: { _count: { select: { userBranchAccess: true } } },
        orderBy: { code: 'asc' },
      }),
    ),
    withSqliteRetry(() =>
      prisma.user.count({ where: { organizationId, ...userScope, allBranches: true } }),
    ),
    withSqliteRetry(() =>
      prisma.user.findMany({
        where: { organizationId, ...userScope },
        include: userInclude(),
        orderBy: { createdAt: 'desc' },
        take: 5,
      }),
    ),
    hasPermission(context, 'security.audit.view')
      ? withSqliteRetry(() =>
          prisma.auditLog.findMany({
            where: { organizationId },
            orderBy: { createdAt: 'desc' },
            take: 5,
          }),
        )
      : Promise.resolve([]),
  ]);
  const roleCounts = await withSqliteRetry(() =>
    prisma.userRole.groupBy({
      by: ['roleId'],
      where: { organizationId, user: userScope },
      _count: { _all: true },
    }),
  );
  const roleCountByRole = new Map(roleCounts.map((row) => [row.roleId, row._count._all]));
  return {
    counts: { total, active, inactive, locked },
    usersByRole: roleRows.map((role) => ({
      code: role.code,
      nameEn: role.nameEn,
      nameAr: role.nameAr,
      count: roleCountByRole.get(role.id) ?? 0,
    })),
    usersByBranch: branchRows.map((branch) => ({
      id: branch.id,
      code: branch.code,
      nameEn: branch.nameEn,
      nameAr: branch.nameAr,
      count: branch._count.userBranchAccess,
    })),
    allBranchesUsers,
    recentUsers: recentUsers.map(serializeUser),
    recentAudit: auditRows.map((row) => ({
      id: row.id,
      action: row.action,
      actorType: row.actorType,
      actorId: row.actorId,
      entityType: row.entityType,
      entityId: row.entityId,
      branchId: row.branchId,
      details: row.details,
      createdAt: row.createdAt.toISOString(),
    })),
  };
}

export async function getUser(context: AuthContext, userId: string): Promise<AdminUserView> {
  requirePermissionForService(context, 'security.user.view');
  return serializeUser(await findTargetUser(context, userId));
}

export async function listAllSessions(
  context: AuthContext,
  limit = 100,
): Promise<AdminSessionWithUser[]> {
  requirePermissionForService(context, 'security.session.manage');
  const safeLimit = Math.min(Math.max(limit, 1), 200);
  const sessions = await withSqliteRetry(() =>
    prisma.session.findMany({
      where: {
        organizationId: context.user.organizationId,
        revokedAt: null,
        ...(context.allBranches ? {} : { user: visibleUserWhere(context) }),
      },
      include: { user: { select: { id: true, email: true, nameEn: true, nameAr: true } } },
      orderBy: { lastSeenAt: 'desc' },
      take: safeLimit,
    }),
  );
  return sessions.map((session) => ({
    id: session.id,
    createdAt: session.createdAt.toISOString(),
    lastSeenAt: session.lastSeenAt.toISOString(),
    idleExpiresAt: session.idleExpiresAt.toISOString(),
    absoluteExpiresAt: session.absoluteExpiresAt.toISOString(),
    revokedAt: session.revokedAt?.toISOString() ?? null,
    ipAddress: session.ipAddress,
    userAgent: session.userAgent,
    user: session.user,
  }));
}

export async function listAuditPage(
  context: AuthContext,
  query: { search?: string; page?: number; pageSize?: number } = {},
): Promise<{
  items: AdminAuditView[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}> {
  requirePermissionForService(context, 'security.audit.view');
  const page = Math.max(1, query.page ?? 1);
  const pageSize = Math.min(Math.max(query.pageSize ?? 25, 1), 100);
  const search = query.search?.trim();
  const where: Prisma.AuditLogWhereInput = {
    organizationId: context.user.organizationId,
    ...(search
      ? {
          OR: [
            { action: { contains: search } },
            { entityType: { contains: search } },
            { entityId: { contains: search } },
            { actorId: { contains: search } },
          ],
        }
      : {}),
  };
  const [rows, total] = await Promise.all([
    withSqliteRetry(() =>
      prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ),
    withSqliteRetry(() => prisma.auditLog.count({ where })),
  ]);
  return {
    items: rows.map((row) => ({
      id: row.id,
      action: row.action,
      actorType: row.actorType,
      actorId: row.actorId,
      entityType: row.entityType,
      entityId: row.entityId,
      branchId: row.branchId,
      details: row.details,
      createdAt: row.createdAt.toISOString(),
    })),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function getUserActivity(
  context: AuthContext,
  userId: string,
  limit = 50,
): Promise<AdminAuditView[]> {
  requirePermissionForService(context, 'security.audit.view');
  await findTargetUser(context, userId);
  const safeLimit = Math.min(Math.max(limit, 1), 200);
  const rows = await withSqliteRetry(() =>
    prisma.auditLog.findMany({
      where: {
        organizationId: context.user.organizationId,
        OR: [
          { entityType: 'user', entityId: userId },
          { actorType: 'user', actorId: userId },
        ],
      },
      orderBy: { createdAt: 'desc' },
      take: safeLimit,
    }),
  );
  return rows.map((row) => ({
    id: row.id,
    action: row.action,
    actorType: row.actorType,
    actorId: row.actorId,
    entityType: row.entityType,
    entityId: row.entityId,
    branchId: row.branchId,
    details: row.details,
    createdAt: row.createdAt.toISOString(),
  }));
}

export async function listProfiles(
  context: AuthContext,
  query: { search?: string; profileType?: string; branchId?: string } = {},
): Promise<AdminProfileView[]> {
  requirePermissionForService(context, 'security.user.profile');
  if (query.branchId) await assertBranchAccess(context, query.branchId);
  const search = query.search?.trim();
  const profiles = await withSqliteRetry(() =>
    prisma.personProfile.findMany({
      where: {
        organizationId: context.user.organizationId,
        ...(query.profileType ? { profileType: query.profileType } : {}),
        ...(query.branchId ? { branchId: query.branchId } : {}),
        ...(context.allBranches ? {} : { branchId: { in: [...context.branchIds] } }),
        ...(search
          ? {
              OR: [
                { nameEn: { contains: search } },
                { nameAr: { contains: search } },
                { referenceCode: { contains: search } },
              ],
            }
          : {}),
      },
      include: {
        user: { select: { id: true } },
        guardianLinks: { include: { student: true } },
      },
      orderBy: [{ profileType: 'asc' }, { nameEn: 'asc' }],
      take: 200,
    }),
  );
  return profiles.map((profile) => ({
    id: profile.id,
    organizationId: profile.organizationId,
    branchId: profile.branchId,
    profileType: profile.profileType as ProfileType,
    referenceCode: profile.referenceCode,
    nameEn: profile.nameEn,
    nameAr: profile.nameAr,
    isActive: profile.isActive,
    linkedUserId: profile.user?.id ?? null,
    guardianStudentLinks: profile.guardianLinks.map((link) => ({
      studentProfileId: link.studentProfileId,
      studentNameEn: link.student.nameEn,
      relationship: link.relationship,
    })),
  }));
}

export async function listRoles(context: AuthContext): Promise<AdminRoleView[]> {
  requirePermissionForService(context, 'security.role.manage');
  const roles = await withSqliteRetry(() =>
    prisma.role.findMany({
      where: { organizationId: context.user.organizationId },
      include: {
        rolePermissions: { include: { permission: true } },
        _count: { select: { userRoles: true } },
      },
      orderBy: { code: 'asc' },
    }),
  );
  return roles.map((role) => ({
    id: role.id,
    code: role.code,
    nameEn: role.nameEn,
    nameAr: role.nameAr,
    description: role.description,
    isSystem: role.isSystem,
    isActive: role.isActive,
    userCount: role._count.userRoles,
    permissionCodes: role.rolePermissions.map((item) => item.permission.code),
  }));
}

export async function listBranches(context: AuthContext): Promise<AdminBranchView[]> {
  requirePermissionForService(context, 'branch.view');
  const branches = await withSqliteRetry(() =>
    prisma.branch.findMany({
      where: { organizationId: context.user.organizationId },
      orderBy: { code: 'asc' },
    }),
  );
  return branches.map((branch) => ({
    id: branch.id,
    code: branch.code,
    nameEn: branch.nameEn,
    nameAr: branch.nameAr,
    isActive: branch.isActive,
  }));
}

export async function listPermissions(context: AuthContext): Promise<AdminPermissionView[]> {
  requirePermissionForService(context, 'security.role.manage');
  const permissions = await withSqliteRetry(() =>
    prisma.permission.findMany({ orderBy: [{ module: 'asc' }, { action: 'asc' }] }),
  );
  return permissions.map((permission) => ({
    code: permission.code,
    module: permission.module,
    action: permission.action as PermissionAction,
    scope: permission.scope as 'organization' | 'branch',
    nameEn: permission.nameEn,
    nameAr: permission.nameAr,
    description: permission.description,
  }));
}

export async function listAudit(context: AuthContext, limit = 100): Promise<AdminAuditView[]> {
  requirePermissionForService(context, 'security.audit.view');
  const safeLimit = Math.min(Math.max(limit, 1), 200);
  const rows = await withSqliteRetry(() =>
    prisma.auditLog.findMany({
      where: { organizationId: context.user.organizationId },
      orderBy: { createdAt: 'desc' },
      take: safeLimit,
    }),
  );
  return rows.map((row) => ({
    id: row.id,
    action: row.action,
    actorType: row.actorType,
    actorId: row.actorId,
    entityType: row.entityType,
    entityId: row.entityId,
    branchId: row.branchId,
    details: row.details,
    createdAt: row.createdAt.toISOString(),
  }));
}

function visibleUserWhere(context: AuthContext): Prisma.UserWhereInput {
  if (context.allBranches) return {};
  const branchIds = [...context.branchIds];
  if (branchIds.length === 0) return { id: { in: ['__no_branch_access__'] } };
  return {
    OR: [
      { branchAccess: { some: { branchId: { in: branchIds } } } },
      { defaultBranchId: { in: branchIds } },
    ],
  };
}

async function findTargetUser(
  context: AuthContext,
  userId: string,
): Promise<UserWithRolesAndBranches> {
  const target = await withSqliteRetry(() =>
    prisma.user.findFirst({
      where: {
        id: userId,
        organizationId: context.user.organizationId,
        ...visibleUserWhere(context),
      },
      include: userInclude(),
    }),
  );
  if (!target) throw new SecurityError(404, 'not_found', 'User was not found');
  return target;
}

async function resolveRoles(context: AuthContext, roleCodes: readonly string[]) {
  const uniqueCodes = [...new Set(roleCodes)];
  if (uniqueCodes.length === 0) return [];
  const roles = await withSqliteRetry(() =>
    prisma.role.findMany({
      where: {
        organizationId: context.user.organizationId,
        code: { in: uniqueCodes },
        isActive: true,
      },
      include: { rolePermissions: { include: { permission: true } } },
    }),
  );
  if (roles.length !== uniqueCodes.length) {
    throw new SecurityError(400, 'invalid_role', 'One or more roles are invalid');
  }
  for (const role of roles) {
    assertCanGrantPermissions(
      context,
      role.rolePermissions.map((item) => item.permission.code),
    );
  }
  return roles;
}

async function resolveBranches(
  context: AuthContext,
  branchCodes: readonly string[],
  allBranches: boolean,
) {
  if (allBranches) assertCanManageAllBranches(context);
  const uniqueCodes = [...new Set(branchCodes)];
  if (uniqueCodes.length === 0) return [];
  const branches = await withSqliteRetry(() =>
    prisma.branch.findMany({
      where: {
        organizationId: context.user.organizationId,
        code: { in: uniqueCodes },
      },
    }),
  );
  if (branches.length !== uniqueCodes.length) {
    throw new SecurityError(400, 'invalid_branch', 'One or more branches are invalid');
  }
  for (const branch of branches) {
    await assertBranchAccess(context, branch.id);
  }
  return branches;
}

function normalizeUsername(value: string): string {
  const username = value.trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9_.-]{2,63}$/.test(username)) {
    throw new SecurityError(
      400,
      'invalid_username',
      'Username must be 3–64 lowercase letters, numbers, dots, underscores, or hyphens',
    );
  }
  return username;
}

function normalizeEmployeeNumber(value: string): string {
  const employeeNumber = value.trim();
  if (!/^[A-Za-z0-9_.-]{1,64}$/.test(employeeNumber)) {
    throw new SecurityError(400, 'invalid_employee_number', 'Employee number is invalid');
  }
  return employeeNumber;
}

async function resolveProfile(
  context: AuthContext,
  personProfileId: string,
  category: UserCategory,
  linkedUserId?: string,
) {
  const profile = await withSqliteRetry(() =>
    prisma.personProfile.findFirst({
      where: { id: personProfileId, organizationId: context.user.organizationId },
      include: { user: { select: { id: true } } },
    }),
  );
  if (!profile) throw new SecurityError(400, 'invalid_profile', 'Profile was not found');
  if (!context.allBranches && (!profile.branchId || !context.branchIds.has(profile.branchId))) {
    throw new SecurityError(400, 'invalid_profile', 'Profile was not found');
  }
  if (profile.user && profile.user.id !== linkedUserId) {
    throw new SecurityError(
      409,
      'profile_linked',
      'This profile is already linked to another user',
    );
  }
  if (
    !isProfileType(profile.profileType) ||
    !profileTypesForCategory(category).includes(profile.profileType)
  ) {
    throw new SecurityError(
      400,
      'profile_category_mismatch',
      'Profile type is not compatible with the selected account category',
    );
  }
  return profile;
}

async function resolveDefaultBranch(
  context: AuthContext,
  branchCode: string | undefined,
  branches: Array<{ id: string; code: string }>,
  allBranches: boolean,
) {
  if (!branchCode) return null;
  const branch = await withSqliteRetry(() =>
    prisma.branch.findFirst({
      where: { organizationId: context.user.organizationId, code: branchCode },
    }),
  );
  if (!branch) throw new SecurityError(400, 'invalid_branch', 'Default branch was not found');
  await assertBranchAccess(context, branch.id);
  if (!allBranches && !branches.some((item) => item.id === branch.id)) {
    throw new SecurityError(
      400,
      'default_branch_not_assigned',
      'Default branch must be one of the assigned branches',
    );
  }
  return branch;
}

export interface CreateUserInput {
  email: string;
  username?: string;
  employeeNumber?: string;
  nameEn: string;
  nameAr?: string;
  category?: UserCategory;
  password: string;
  mustChangePassword?: boolean;
  roleCodes?: string[];
  branchCodes?: string[];
  allBranches?: boolean;
  defaultBranchCode?: string;
  personProfileId?: string;
}

export async function createUser(
  context: AuthContext,
  input: CreateUserInput,
): Promise<AdminUserView> {
  requirePermissionForService(context, 'security.user.create');
  if (input.personProfileId !== undefined) {
    requirePermissionForService(context, 'security.user.profile');
  }
  const email = normalizeEmail(input.email);
  assertPasswordPolicy(input.password, { email });
  const category = input.category ?? 'ADMIN_STAFF';
  if (!isUserCategory(category)) {
    throw new SecurityError(400, 'invalid_category', 'Account category is invalid');
  }
  const username = input.username ? normalizeUsername(input.username) : null;
  const employeeNumber = input.employeeNumber
    ? normalizeEmployeeNumber(input.employeeNumber)
    : null;
  const roles = await resolveRoles(context, input.roleCodes ?? []);
  const allBranches = input.allBranches ?? false;
  if (!context.allBranches && !allBranches && (input.branchCodes ?? []).length === 0) {
    throw new SecurityError(
      400,
      'branch_required',
      'At least one authorized branch is required for this account',
    );
  }
  const branches = await resolveBranches(context, input.branchCodes ?? [], allBranches);
  const defaultBranch = await resolveDefaultBranch(
    context,
    input.defaultBranchCode,
    branches,
    allBranches,
  );
  const profile = input.personProfileId
    ? await resolveProfile(context, input.personProfileId, category)
    : null;
  const passwordHash = await hashPassword(input.password);

  try {
    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          organizationId: context.user.organizationId,
          email,
          username,
          employeeNumber,
          nameEn: input.nameEn,
          nameAr: input.nameAr ?? null,
          category,
          passwordHash,
          mustChangePassword: input.mustChangePassword ?? false,
          allBranches,
          defaultBranchId: defaultBranch?.id ?? null,
          personProfileId: profile?.id ?? null,
        },
      });
      if (roles.length > 0) {
        await tx.userRole.createMany({
          data: roles.map((role) => ({
            organizationId: context.user.organizationId,
            userId: user.id,
            roleId: role.id,
          })),
        });
      }
      if (branches.length > 0) {
        await tx.userBranchAccess.createMany({
          data: branches.map((branch) => ({
            organizationId: context.user.organizationId,
            userId: user.id,
            branchId: branch.id,
          })),
        });
      }
      await recordAuditEvent(tx, {
        organizationId: context.user.organizationId,
        actorType: 'user',
        actorId: context.user.id,
        action: SECURITY_AUDIT_ACTIONS.userCreated,
        entityType: 'user',
        entityId: user.id,
        details: {
          roleCodes: roles.map((role) => role.code),
          category,
          profileId: profile?.id ?? null,
        },
      });
      return user;
    });
    return serializeUser(await findTargetUser(context, created.id));
  } catch (error) {
    if (error instanceof SecurityError) throw error;
    if (isUniqueConstraintError(error)) {
      throw new SecurityError(
        409,
        'account_exists',
        'A user with this email, username, or employee number already exists',
      );
    }
    throw error;
  }
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === 'P2002'
  );
}

export interface UpdateUserInput {
  email?: string;
  username?: string | null;
  employeeNumber?: string | null;
  nameEn?: string;
  nameAr?: string | null;
  category?: UserCategory;
  isActive?: boolean;
  allBranches?: boolean;
  defaultBranchCode?: string | null;
  personProfileId?: string | null;
}

export async function updateUser(
  context: AuthContext,
  userId: string,
  input: UpdateUserInput,
): Promise<AdminUserView> {
  requirePermissionForService(context, 'security.user.update');
  const target = await findTargetUser(context, userId);

  if (input.personProfileId !== undefined) {
    requirePermissionForService(context, 'security.user.profile');
  }
  if (input.defaultBranchCode !== undefined) {
    requirePermissionForService(context, 'security.user.manage');
  }
  if (input.isActive !== undefined) {
    requirePermissionForService(context, 'security.user.deactivate');
    if (!input.isActive && target.id === context.user.id) {
      throw new SecurityError(
        400,
        'cannot_deactivate_self',
        'You cannot deactivate your own account',
      );
    }
  }
  if (input.allBranches !== undefined) {
    requirePermissionForService(context, 'security.user.manage');
    if (target.id === context.user.id) {
      throw new SecurityError(
        400,
        'cannot_change_own_branches',
        'You cannot change your own branch access',
      );
    }
    if (input.allBranches) {
      requirePermissionForService(context, 'security.user.manage');
      assertCanManageAllBranches(context);
    }
  }

  const email = input.email ? normalizeEmail(input.email) : undefined;
  const category = input.category;
  if (category !== undefined && !isUserCategory(category)) {
    throw new SecurityError(400, 'invalid_category', 'Account category is invalid');
  }
  const username =
    input.username === undefined
      ? undefined
      : input.username === null
        ? null
        : normalizeUsername(input.username);
  const employeeNumber =
    input.employeeNumber === undefined
      ? undefined
      : input.employeeNumber === null
        ? null
        : normalizeEmployeeNumber(input.employeeNumber);
  const currentBranches = target.branchAccess.map((access) => ({
    id: access.branch.id,
    code: access.branch.code,
  }));
  const defaultBranch =
    input.defaultBranchCode === undefined
      ? undefined
      : input.defaultBranchCode === null
        ? null
        : await resolveDefaultBranch(
            context,
            input.defaultBranchCode,
            currentBranches,
            input.allBranches ?? target.allBranches,
          );
  if (
    category !== undefined &&
    input.personProfileId === undefined &&
    target.personProfile &&
    !profileTypesForCategory(category).includes(target.personProfile.profileType as ProfileType)
  ) {
    throw new SecurityError(
      400,
      'profile_category_mismatch',
      'The linked profile is not compatible with the selected account category',
    );
  }
  const profile =
    input.personProfileId === undefined
      ? undefined
      : input.personProfileId === null
        ? null
        : await resolveProfile(
            context,
            input.personProfileId,
            category ?? (target.category as UserCategory),
            target.id,
          );
  try {
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: target.id },
        data: {
          ...(email ? { email } : {}),
          ...(username !== undefined ? { username } : {}),
          ...(employeeNumber !== undefined ? { employeeNumber } : {}),
          ...(input.nameEn !== undefined ? { nameEn: input.nameEn } : {}),
          ...(input.nameAr !== undefined ? { nameAr: input.nameAr } : {}),
          ...(category !== undefined ? { category } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          ...(input.allBranches !== undefined ? { allBranches: input.allBranches } : {}),
          ...(defaultBranch !== undefined ? { defaultBranchId: defaultBranch?.id ?? null } : {}),
          ...(profile !== undefined ? { personProfileId: profile?.id ?? null } : {}),
        },
      });
      if (input.isActive === false) {
        await tx.session.updateMany({
          where: { organizationId: target.organizationId, userId: target.id, revokedAt: null },
          data: { revokedAt: new Date(), revokedReason: 'account_deactivated' },
        });
      }
      await recordAuditEvent(tx, {
        organizationId: target.organizationId,
        actorType: 'user',
        actorId: context.user.id,
        action:
          input.isActive === false
            ? SECURITY_AUDIT_ACTIONS.userDeactivated
            : input.isActive === true
              ? SECURITY_AUDIT_ACTIONS.userActivated
              : SECURITY_AUDIT_ACTIONS.userUpdated,
        entityType: 'user',
        entityId: target.id,
        details: {
          fields: Object.keys(input).filter(
            (key) => input[key as keyof UpdateUserInput] !== undefined,
          ),
        },
      });
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new SecurityError(
        409,
        'account_exists',
        'A user with this email, username, or employee number already exists',
      );
    }
    throw error;
  }

  return serializeUser(await findTargetUser(context, target.id));
}

export async function assignRoles(
  context: AuthContext,
  userId: string,
  roleCodes: readonly string[],
): Promise<AdminUserView> {
  requirePermissionForService(context, 'security.user.manage');
  const target = await findTargetUser(context, userId);
  if (target.id === context.user.id) {
    throw new SecurityError(400, 'cannot_change_own_roles', 'You cannot change your own roles');
  }
  const roles = await resolveRoles(context, roleCodes);
  await prisma.$transaction(async (tx) => {
    await tx.userRole.deleteMany({
      where: { organizationId: target.organizationId, userId: target.id },
    });
    if (roles.length > 0) {
      await tx.userRole.createMany({
        data: roles.map((role) => ({
          organizationId: target.organizationId,
          userId: target.id,
          roleId: role.id,
        })),
      });
    }
    await recordAuditEvent(tx, {
      organizationId: target.organizationId,
      actorType: 'user',
      actorId: context.user.id,
      action: SECURITY_AUDIT_ACTIONS.rolesChanged,
      entityType: 'user',
      entityId: target.id,
      details: { roleCodes: roles.map((role) => role.code) },
    });
  });
  return serializeUser(await findTargetUser(context, target.id));
}

export async function assignBranches(
  context: AuthContext,
  userId: string,
  branchCodes: readonly string[],
  allBranches: boolean,
  defaultBranchCode?: string | null,
): Promise<AdminUserView> {
  requirePermissionForService(context, 'security.user.manage');
  const target = await findTargetUser(context, userId);
  if (target.id === context.user.id) {
    throw new SecurityError(
      400,
      'cannot_change_own_branches',
      'You cannot change your own branch access',
    );
  }
  const branches = await resolveBranches(context, branchCodes, allBranches);
  const selectedDefault =
    defaultBranchCode === undefined
      ? target.defaultBranchId &&
        (allBranches || branches.some((branch) => branch.id === target.defaultBranchId))
        ? (branches.find((branch) => branch.id === target.defaultBranchId) ??
          (allBranches ? target.defaultBranch : null))
        : (branches[0] ?? null)
      : await resolveDefaultBranch(context, defaultBranchCode ?? undefined, branches, allBranches);
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: target.id },
      data: { allBranches, defaultBranchId: selectedDefault?.id ?? null },
    });
    await tx.userBranchAccess.deleteMany({
      where: { organizationId: target.organizationId, userId: target.id },
    });
    if (branches.length > 0) {
      await tx.userBranchAccess.createMany({
        data: branches.map((branch) => ({
          organizationId: target.organizationId,
          userId: target.id,
          branchId: branch.id,
        })),
      });
    }
    await recordAuditEvent(tx, {
      organizationId: target.organizationId,
      actorType: 'user',
      actorId: context.user.id,
      action: SECURITY_AUDIT_ACTIONS.branchesChanged,
      entityType: 'user',
      entityId: target.id,
      details: {
        allBranches,
        branchCodes: branches.map((branch) => branch.code),
        defaultBranchCode: selectedDefault?.code ?? null,
      },
    });
  });
  return serializeUser(await findTargetUser(context, target.id));
}

export async function lockUser(
  context: AuthContext,
  userId: string,
  reason?: string,
): Promise<AdminUserView> {
  requirePermissionForService(context, 'security.user.lock');
  const target = await findTargetUser(context, userId);
  if (target.id === context.user.id) {
    throw new SecurityError(400, 'cannot_lock_self', 'You cannot lock your own account');
  }
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: target.id },
      data: {
        isLocked: true,
        lockedAt: new Date(),
        lockedReason: reason?.trim() || 'administrator_lock',
        failedLoginCount: 0,
        lockedUntil: null,
      },
    });
    await tx.session.updateMany({
      where: { organizationId: target.organizationId, userId: target.id, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: 'account_locked' },
    });
    await recordAuditEvent(tx, {
      organizationId: target.organizationId,
      actorType: 'user',
      actorId: context.user.id,
      action: SECURITY_AUDIT_ACTIONS.userLocked,
      entityType: 'user',
      entityId: target.id,
      details: { reason: reason?.trim() || 'administrator_lock' },
    });
  });
  return serializeUser(await findTargetUser(context, target.id));
}

export async function unlockUser(context: AuthContext, userId: string): Promise<AdminUserView> {
  requirePermissionForService(context, 'security.user.lock');
  const target = await findTargetUser(context, userId);
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: target.id },
      data: {
        isLocked: false,
        lockedAt: null,
        lockedReason: null,
        failedLoginCount: 0,
        lockedUntil: null,
      },
    });
    await recordAuditEvent(tx, {
      organizationId: target.organizationId,
      actorType: 'user',
      actorId: context.user.id,
      action: SECURITY_AUDIT_ACTIONS.userUnlocked,
      entityType: 'user',
      entityId: target.id,
    });
  });
  return serializeUser(await findTargetUser(context, target.id));
}

export interface CreateProfileInput {
  profileType: ProfileType;
  referenceCode: string;
  nameEn: string;
  nameAr?: string;
  branchCode?: string;
}

export async function createProfile(
  context: AuthContext,
  input: CreateProfileInput,
): Promise<AdminProfileView> {
  requirePermissionForService(context, 'security.user.profile');
  if (!isProfileType(input.profileType)) {
    throw new SecurityError(400, 'invalid_profile_type', 'Profile type is invalid');
  }
  let branchId: string | null = null;
  if (!context.allBranches && !input.branchCode) {
    throw new SecurityError(400, 'branch_required', 'A branch is required for this profile');
  }
  if (input.branchCode) {
    const branch = await withSqliteRetry(() =>
      prisma.branch.findFirst({
        where: { organizationId: context.user.organizationId, code: input.branchCode },
      }),
    );
    if (!branch) throw new SecurityError(400, 'invalid_branch', 'Branch was not found');
    await assertBranchAccess(context, branch.id);
    branchId = branch.id;
  }
  try {
    const profile = await prisma.$transaction(async (tx) => {
      const created = await tx.personProfile.create({
        data: {
          organizationId: context.user.organizationId,
          branchId,
          profileType: input.profileType,
          referenceCode: input.referenceCode.trim(),
          nameEn: input.nameEn.trim(),
          nameAr: input.nameAr?.trim() || null,
        },
      });
      await recordAuditEvent(tx, {
        organizationId: context.user.organizationId,
        actorType: 'user',
        actorId: context.user.id,
        action: SECURITY_AUDIT_ACTIONS.profileCreated,
        entityType: 'person_profile',
        entityId: created.id,
        details: { profileType: created.profileType, referenceCode: created.referenceCode },
      });
      return created;
    });
    const profiles = await listProfiles(context, { search: profile.referenceCode });
    const result = profiles.find((item) => item.id === profile.id);
    if (!result) throw new SecurityError(500, 'profile_read_failed', 'Profile could not be read');
    return result;
  } catch (error) {
    if (error instanceof SecurityError) throw error;
    if (isUniqueConstraintError(error)) {
      throw new SecurityError(
        409,
        'profile_exists',
        'A profile with this reference code already exists',
      );
    }
    throw error;
  }
}

export async function linkGuardianStudent(
  context: AuthContext,
  guardianProfileId: string,
  studentProfileId: string,
  relationship?: string,
): Promise<void> {
  requirePermissionForService(context, 'security.user.profile');
  const [guardian, student] = await Promise.all([
    withSqliteRetry(() =>
      prisma.personProfile.findFirst({
        where: { id: guardianProfileId, organizationId: context.user.organizationId },
      }),
    ),
    withSqliteRetry(() =>
      prisma.personProfile.findFirst({
        where: { id: studentProfileId, organizationId: context.user.organizationId },
      }),
    ),
  ]);
  if (!guardian || !student) throw new SecurityError(404, 'not_found', 'Profile was not found');
  if (
    !context.allBranches &&
    (!guardian.branchId ||
      !context.branchIds.has(guardian.branchId) ||
      !student.branchId ||
      !context.branchIds.has(student.branchId))
  ) {
    throw new SecurityError(404, 'not_found', 'Profile was not found');
  }
  if (guardian.profileType !== 'GUARDIAN' || student.profileType !== 'STUDENT') {
    throw new SecurityError(
      400,
      'invalid_profile_link',
      'Only a guardian profile can be linked to a student profile',
    );
  }
  try {
    await prisma.$transaction(async (tx) => {
      await tx.guardianStudentLink.create({
        data: {
          organizationId: context.user.organizationId,
          guardianProfileId: guardian.id,
          studentProfileId: student.id,
          relationship: relationship?.trim() || null,
        },
      });
      await recordAuditEvent(tx, {
        organizationId: context.user.organizationId,
        actorType: 'user',
        actorId: context.user.id,
        action: SECURITY_AUDIT_ACTIONS.guardianStudentLinked,
        entityType: 'person_profile',
        entityId: guardian.id,
        details: { studentProfileId: student.id },
      });
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new SecurityError(409, 'link_exists', 'This guardian is already linked to the student');
    }
    throw error;
  }
}

export async function unlinkGuardianStudent(
  context: AuthContext,
  guardianProfileId: string,
  studentProfileId: string,
): Promise<void> {
  requirePermissionForService(context, 'security.user.profile');
  const result = await prisma.$transaction(async (tx) => {
    const deleted = await tx.guardianStudentLink.deleteMany({
      where: {
        organizationId: context.user.organizationId,
        guardianProfileId,
        studentProfileId,
      },
    });
    if (deleted.count === 0) throw new SecurityError(404, 'not_found', 'Link was not found');
    await recordAuditEvent(tx, {
      organizationId: context.user.organizationId,
      actorType: 'user',
      actorId: context.user.id,
      action: SECURITY_AUDIT_ACTIONS.guardianStudentUnlinked,
      entityType: 'person_profile',
      entityId: guardianProfileId,
      details: { studentProfileId },
    });
    return deleted.count;
  });
  if (result === 0) throw new SecurityError(404, 'not_found', 'Link was not found');
}

export interface CopyRoleInput {
  code: string;
  nameEn: string;
  nameAr: string;
  description?: string;
}

export async function copyRole(
  context: AuthContext,
  sourceRoleId: string,
  input: CopyRoleInput,
): Promise<AdminRoleView> {
  requirePermissionForService(context, 'security.role.copy');
  requirePermissionForService(context, 'security.role.manage');
  const source = await withSqliteRetry(() =>
    prisma.role.findFirst({
      where: { id: sourceRoleId, organizationId: context.user.organizationId },
      include: { rolePermissions: { include: { permission: true } } },
    }),
  );
  if (!source) throw new SecurityError(404, 'not_found', 'Role was not found');
  const permissionCodes = source.rolePermissions.map((item) => item.permission.code);
  const permissions = await validatePermissionCodes(context, permissionCodes);
  try {
    const role = await prisma.$transaction(async (tx) => {
      const created = await tx.role.create({
        data: {
          organizationId: context.user.organizationId,
          code: input.code,
          nameEn: input.nameEn,
          nameAr: input.nameAr,
          description: input.description ?? source.description,
          isSystem: false,
          isActive: true,
        },
      });
      await tx.rolePermission.createMany({
        data: permissions.map((permission) => ({
          roleId: created.id,
          permissionId: permission.id,
        })),
      });
      await recordAuditEvent(tx, {
        organizationId: context.user.organizationId,
        actorType: 'user',
        actorId: context.user.id,
        action: SECURITY_AUDIT_ACTIONS.roleCopied,
        entityType: 'role',
        entityId: created.id,
        details: { sourceRoleId: source.id, code: created.code },
      });
      return created;
    });
    const roles = await listRoles(context);
    const result = roles.find((item) => item.id === role.id);
    if (!result) throw new SecurityError(500, 'role_read_failed', 'Role could not be read');
    return result;
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new SecurityError(409, 'role_exists', 'A role with this code already exists');
    }
    throw error;
  }
}

export async function setRoleActive(
  context: AuthContext,
  roleId: string,
  isActive: boolean,
): Promise<AdminRoleView> {
  requirePermissionForService(context, 'security.role.manage');
  const role = await withSqliteRetry(() =>
    prisma.role.findFirst({
      where: { id: roleId, organizationId: context.user.organizationId },
      include: { _count: { select: { userRoles: true } } },
    }),
  );
  if (!role) throw new SecurityError(404, 'not_found', 'Role was not found');
  if (role.isSystem)
    throw new SecurityError(403, 'system_role', 'System roles cannot be deactivated');
  if (!isActive && role._count.userRoles > 0) {
    throw new SecurityError(409, 'role_in_use', 'A role assigned to users cannot be deactivated');
  }
  await prisma.$transaction(async (tx) => {
    await tx.role.update({ where: { id: role.id }, data: { isActive } });
    await recordAuditEvent(tx, {
      organizationId: role.organizationId,
      actorType: 'user',
      actorId: context.user.id,
      action: isActive
        ? SECURITY_AUDIT_ACTIONS.roleUpdated
        : SECURITY_AUDIT_ACTIONS.roleDeactivated,
      entityType: 'role',
      entityId: role.id,
      details: { isActive },
    });
  });
  const roles = await listRoles(context);
  const result = roles.find((item) => item.id === role.id);
  if (!result) throw new SecurityError(500, 'role_read_failed', 'Role could not be read');
  return result;
}

export async function listSessions(
  context: AuthContext,
  userId: string,
): Promise<AdminSessionView[]> {
  requirePermissionForService(context, 'security.session.manage');
  const target = await findTargetUser(context, userId);
  return listSessionsForUser(target.organizationId, target.id);
}

export async function revokeSession(context: AuthContext, sessionId: string): Promise<void> {
  requirePermissionForService(context, 'security.session.manage');
  const session = await withSqliteRetry(() =>
    prisma.session.findFirst({
      where: { id: sessionId, organizationId: context.user.organizationId },
    }),
  );
  if (!session) throw new SecurityError(404, 'not_found', 'Session was not found');
  await findTargetUser(context, session.userId);
  await revokeSessionById(session.id, 'administrator_revoked');
  await recordAuditEvent(prisma, {
    organizationId: session.organizationId,
    actorType: 'user',
    actorId: context.user.id,
    action: SECURITY_AUDIT_ACTIONS.sessionRevoked,
    entityType: 'session',
    entityId: session.id,
  });
}

export async function revokeUserSessionsForAdmin(
  context: AuthContext,
  userId: string,
): Promise<number> {
  requirePermissionForService(context, 'security.session.manage');
  const target = await findTargetUser(context, userId);
  const count = await revokeUserSessions(target.organizationId, target.id, 'administrator_revoked');
  await recordAuditEvent(prisma, {
    organizationId: target.organizationId,
    actorType: 'user',
    actorId: context.user.id,
    action: SECURITY_AUDIT_ACTIONS.sessionsRevoked,
    entityType: 'user',
    entityId: target.id,
    details: { count },
  });
  return count;
}

export interface RoleInput {
  code: string;
  nameEn: string;
  nameAr: string;
  description?: string;
  permissionCodes: string[];
}

async function validatePermissionCodes(
  context: AuthContext,
  permissionCodes: readonly string[],
): Promise<Array<{ id: string; code: string }>> {
  const uniqueCodes = [...new Set(permissionCodes)];
  const permissions = await withSqliteRetry(() =>
    prisma.permission.findMany({
      where: { code: { in: uniqueCodes } },
      select: { id: true, code: true },
    }),
  );
  if (permissions.length !== uniqueCodes.length) {
    throw new SecurityError(400, 'invalid_permission', 'One or more permissions are invalid');
  }
  assertCanGrantPermissions(context, uniqueCodes);
  return permissions;
}

export async function createRole(context: AuthContext, input: RoleInput): Promise<AdminRoleView> {
  requirePermissionForService(context, 'security.role.manage');
  const permissions = await validatePermissionCodes(context, input.permissionCodes);
  const role = await prisma.$transaction(async (tx) => {
    const created = await tx.role.create({
      data: {
        organizationId: context.user.organizationId,
        code: input.code,
        nameEn: input.nameEn,
        nameAr: input.nameAr,
        description: input.description ?? null,
      },
    });
    await tx.rolePermission.createMany({
      data: permissions.map((permission) => ({
        roleId: created.id,
        permissionId: permission.id,
      })),
    });
    await recordAuditEvent(tx, {
      organizationId: context.user.organizationId,
      actorType: 'user',
      actorId: context.user.id,
      action: SECURITY_AUDIT_ACTIONS.roleCreated,
      entityType: 'role',
      entityId: created.id,
      details: {
        code: created.code,
        permissionCodes: permissions.map((permission) => permission.code),
      },
    });
    return created;
  });
  const roles = await listRoles(context);
  const result = roles.find((item) => item.id === role.id);
  if (!result) throw new SecurityError(500, 'role_read_failed', 'Role could not be read');
  return result;
}

export async function updateRole(
  context: AuthContext,
  roleId: string,
  input: Omit<RoleInput, 'code'>,
): Promise<AdminRoleView> {
  requirePermissionForService(context, 'security.role.manage');
  const role = await withSqliteRetry(() =>
    prisma.role.findFirst({
      where: { id: roleId, organizationId: context.user.organizationId },
    }),
  );
  if (!role) throw new SecurityError(404, 'not_found', 'Role was not found');
  if (role.isSystem) {
    throw new SecurityError(403, 'system_role', 'System roles cannot be modified');
  }
  const permissions = await validatePermissionCodes(context, input.permissionCodes);
  await prisma.$transaction(async (tx) => {
    await tx.role.update({
      where: { id: role.id },
      data: {
        nameEn: input.nameEn,
        nameAr: input.nameAr,
        description: input.description ?? null,
      },
    });
    await tx.rolePermission.deleteMany({ where: { roleId: role.id } });
    await tx.rolePermission.createMany({
      data: permissions.map((permission) => ({
        roleId: role.id,
        permissionId: permission.id,
      })),
    });
    await recordAuditEvent(tx, {
      organizationId: role.organizationId,
      actorType: 'user',
      actorId: context.user.id,
      action: SECURITY_AUDIT_ACTIONS.roleUpdated,
      entityType: 'role',
      entityId: role.id,
      details: { permissionCodes: permissions.map((permission) => permission.code) },
    });
  });
  const roles = await listRoles(context);
  const result = roles.find((item) => item.id === role.id);
  if (!result) throw new SecurityError(500, 'role_read_failed', 'Role could not be read');
  return result;
}
