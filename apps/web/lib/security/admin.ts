import 'server-only';
import type { Prisma } from '@/src/generated/prisma/client';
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
  nameEn: string;
  nameAr: string | null;
  isActive: boolean;
  allBranches: boolean;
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

function requirePermissionForService(context: AuthContext, permission: string): void {
  if (!hasPermission(context, permission)) {
    throw new SecurityError(403, 'forbidden', 'You are not authorized to perform this action');
  }
}

function userInclude() {
  return {
    roles: { include: { role: true } },
    branchAccess: { include: { branch: true } },
  } satisfies Prisma.UserInclude;
}

type UserWithRolesAndBranches = Prisma.UserGetPayload<{ include: ReturnType<typeof userInclude> }>;

function serializeUser(user: UserWithRolesAndBranches): AdminUserView {
  return {
    id: user.id,
    organizationId: user.organizationId,
    email: user.email,
    nameEn: user.nameEn,
    nameAr: user.nameAr,
    isActive: user.isActive,
    allBranches: user.allBranches,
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
      where: { organizationId: context.user.organizationId },
      include: userInclude(),
      orderBy: { createdAt: 'asc' },
    }),
  );
  return users.map(serializeUser);
}

export async function listRoles(context: AuthContext): Promise<AdminRoleView[]> {
  requirePermissionForService(context, 'security.role.manage');
  const roles = await withSqliteRetry(() =>
    prisma.role.findMany({
      where: { organizationId: context.user.organizationId },
      include: { rolePermissions: { include: { permission: true } } },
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

async function findTargetUser(
  context: AuthContext,
  userId: string,
): Promise<UserWithRolesAndBranches> {
  const target = await withSqliteRetry(() =>
    prisma.user.findFirst({
      where: { id: userId, organizationId: context.user.organizationId },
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

export interface CreateUserInput {
  email: string;
  nameEn: string;
  nameAr?: string;
  password: string;
  roleCodes?: string[];
  branchCodes?: string[];
  allBranches?: boolean;
}

export async function createUser(
  context: AuthContext,
  input: CreateUserInput,
): Promise<AdminUserView> {
  requirePermissionForService(context, 'security.user.create');
  const email = normalizeEmail(input.email);
  assertPasswordPolicy(input.password, { email });
  const roles = await resolveRoles(context, input.roleCodes ?? []);
  const allBranches = input.allBranches ?? false;
  const branches = await resolveBranches(context, input.branchCodes ?? [], allBranches);
  const passwordHash = await hashPassword(input.password);

  try {
    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          organizationId: context.user.organizationId,
          email,
          nameEn: input.nameEn,
          nameAr: input.nameAr ?? null,
          passwordHash,
          allBranches,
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
        details: { roleCodes: roles.map((role) => role.code) },
      });
      return user;
    });
    return serializeUser(await findTargetUser(context, created.id));
  } catch (error) {
    if (error instanceof SecurityError) throw error;
    if (isUniqueConstraintError(error)) {
      throw new SecurityError(409, 'email_exists', 'A user with this email already exists');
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
  nameEn?: string;
  nameAr?: string | null;
  isActive?: boolean;
  allBranches?: boolean;
}

export async function updateUser(
  context: AuthContext,
  userId: string,
  input: UpdateUserInput,
): Promise<AdminUserView> {
  requirePermissionForService(context, 'security.user.update');
  const target = await findTargetUser(context, userId);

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
  if (input.allBranches !== undefined && input.allBranches) {
    requirePermissionForService(context, 'security.user.manage');
    assertCanManageAllBranches(context);
  }

  const email = input.email ? normalizeEmail(input.email) : undefined;
  try {
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: target.id },
        data: {
          ...(email ? { email } : {}),
          ...(input.nameEn !== undefined ? { nameEn: input.nameEn } : {}),
          ...(input.nameAr !== undefined ? { nameAr: input.nameAr } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          ...(input.allBranches !== undefined ? { allBranches: input.allBranches } : {}),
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
      throw new SecurityError(409, 'email_exists', 'A user with this email already exists');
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
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: target.id },
      data: { allBranches },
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
      details: { allBranches, branchCodes: branches.map((branch) => branch.code) },
    });
  });
  return serializeUser(await findTargetUser(context, target.id));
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
