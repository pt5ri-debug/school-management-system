import 'server-only';
import { prisma } from '../db';
import { getEnvironment } from '../env';
import { recordAuditEvent } from '../audit';
import { withSqliteRetry } from '../sqlite-retry';
import { SECURITY_AUDIT_ACTIONS } from './constants';
import { SecurityError } from './errors';
import {
  equalizeUnknownAccountTiming,
  assertPasswordPolicy,
  hashPassword,
  verifyPassword,
} from './password';
import {
  createSession,
  getClientAddress,
  getUserAgent,
  revokeSessionById,
  revokeUserSessions,
  type AuthContext,
  type CreatedSession,
} from './session';
import { hashToken, randomToken } from './tokens';

export interface LoginInput {
  email: string;
  password: string;
}

export interface LoginResult {
  session: CreatedSession;
  user: {
    id: string;
    organizationId: string;
    email: string;
    nameEn: string;
    nameAr: string | null;
    category: string;
    mustChangePassword: boolean;
    defaultBranchId: string | null;
    personProfileId: string | null;
    roles: string[];
    permissions: string[];
    branchIds: string[];
    allBranches: boolean;
  };
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function genericLoginError(): SecurityError {
  return new SecurityError(401, 'invalid_credentials', 'Unable to sign in');
}

async function recordLoginAttempt(input: {
  organizationId: string | null;
  userId: string | null;
  email: string;
  request: Request;
  success: boolean;
  failureReason?: string;
}): Promise<void> {
  await withSqliteRetry(() =>
    prisma.loginAttempt.create({
      data: {
        organizationId: input.organizationId,
        userId: input.userId,
        email: input.email,
        ipAddress: getClientAddress(input.request),
        userAgent: getUserAgent(input.request),
        success: input.success,
        failureReason: input.failureReason ?? null,
      },
    }),
  );
}

async function auditLogin(
  organizationId: string,
  actorId: string,
  action: string,
  details: Record<string, unknown>,
): Promise<void> {
  await recordAuditEvent(prisma, {
    organizationId,
    actorType: 'user',
    actorId,
    action,
    entityType: 'user',
    entityId: actorId,
    details,
  });
}

export async function login(
  input: LoginInput,
  request: Request,
  existingToken?: string | null,
): Promise<LoginResult> {
  const email = normalizeEmail(input.email);
  const user = await withSqliteRetry(() => prisma.user.findUnique({ where: { email } }));
  const env = getEnvironment();

  if (!user) {
    await equalizeUnknownAccountTiming(input.password);
    await recordLoginAttempt({
      organizationId: null,
      userId: null,
      email,
      request,
      success: false,
      failureReason: 'invalid_credentials',
    });
    throw genericLoginError();
  }

  if (!user.isActive || user.isLocked) {
    await equalizeUnknownAccountTiming(input.password);
    await recordLoginAttempt({
      organizationId: user.organizationId,
      userId: user.id,
      email,
      request,
      success: false,
      failureReason: user.isLocked ? 'account_locked' : 'account_disabled',
    });
    await auditLogin(user.organizationId, user.id, SECURITY_AUDIT_ACTIONS.loginFailed, {
      reason: user.isLocked ? 'account_locked' : 'account_disabled',
    });
    throw genericLoginError();
  }

  const now = new Date();
  if (user.lockedUntil && user.lockedUntil > now) {
    await equalizeUnknownAccountTiming(input.password);
    await recordLoginAttempt({
      organizationId: user.organizationId,
      userId: user.id,
      email,
      request,
      success: false,
      failureReason: 'temporarily_locked',
    });
    await auditLogin(user.organizationId, user.id, SECURITY_AUDIT_ACTIONS.loginFailed, {
      reason: 'temporarily_locked',
    });
    throw genericLoginError();
  }

  const valid = await verifyPassword(user.passwordHash, input.password);
  if (!valid) {
    const failedCount = user.failedLoginCount + 1;
    const lockedUntil =
      failedCount >= env.LOGIN_MAX_ATTEMPTS
        ? new Date(now.getTime() + env.LOGIN_LOCK_MINUTES * 60_000)
        : null;
    await withSqliteRetry(() =>
      prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginCount: failedCount,
          lockedUntil,
        },
      }),
    );
    await recordLoginAttempt({
      organizationId: user.organizationId,
      userId: user.id,
      email,
      request,
      success: false,
      failureReason: lockedUntil ? 'temporarily_locked' : 'invalid_credentials',
    });
    await auditLogin(user.organizationId, user.id, SECURITY_AUDIT_ACTIONS.loginFailed, {
      reason: lockedUntil ? 'temporarily_locked' : 'invalid_credentials',
    });
    throw genericLoginError();
  }

  await withSqliteRetry(() =>
    prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginCount: 0,
        lockedUntil: null,
        lastLoginAt: now,
      },
    }),
  );

  const session = await createSession(user.id, user.organizationId, request, existingToken);
  await recordLoginAttempt({
    organizationId: user.organizationId,
    userId: user.id,
    email,
    request,
    success: true,
  });
  await auditLogin(user.organizationId, user.id, SECURITY_AUDIT_ACTIONS.loginSucceeded, {
    sessionId: session.sessionId,
  });

  const auth = await prisma.user.findUniqueOrThrow({
    where: { id: user.id },
    include: {
      roles: {
        include: {
          role: {
            include: { rolePermissions: { include: { permission: true } } },
          },
        },
      },
      branchAccess: true,
    },
  });
  const activeRoles = auth.roles.filter((userRole) => userRole.role.isActive);
  const permissions = [
    ...new Set(
      activeRoles.flatMap((userRole) =>
        userRole.role.rolePermissions.map((rolePermission) => rolePermission.permission.code),
      ),
    ),
  ];

  return {
    session,
    user: {
      id: auth.id,
      organizationId: auth.organizationId,
      email: auth.email,
      nameEn: auth.nameEn,
      nameAr: auth.nameAr,
      category: auth.category,
      mustChangePassword: auth.mustChangePassword,
      defaultBranchId: auth.defaultBranchId,
      personProfileId: auth.personProfileId,
      roles: activeRoles.map((userRole) => userRole.role.code),
      permissions,
      branchIds: auth.branchAccess.map((access) => access.branchId),
      allBranches: auth.allBranches,
    },
  };
}

export async function logout(context: AuthContext): Promise<void> {
  await revokeSessionById(context.sessionId, 'logout');
  await recordAuditEvent(prisma, {
    organizationId: context.user.organizationId,
    actorType: 'user',
    actorId: context.user.id,
    action: SECURITY_AUDIT_ACTIONS.logout,
    entityType: 'session',
    entityId: context.sessionId,
  });
}

export async function changePassword(
  context: AuthContext,
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  const user = await withSqliteRetry(() =>
    prisma.user.findFirst({
      where: { id: context.user.id, organizationId: context.user.organizationId },
    }),
  );
  if (!user) throw new SecurityError(401, 'authentication_required', 'Authentication is required');
  if (!(await verifyPassword(user.passwordHash, currentPassword))) {
    throw new SecurityError(400, 'current_password_invalid', 'Current password is incorrect');
  }
  if (currentPassword === newPassword) {
    throw new SecurityError(400, 'password_reused', 'New password must be different');
  }
  assertPasswordPolicy(newPassword, { email: user.email });
  const passwordHash = await hashPassword(newPassword);
  await withSqliteRetry(() =>
    prisma.user.update({
      where: { id: user.id },
      data: { passwordHash, passwordChangedAt: new Date(), mustChangePassword: false },
    }),
  );
  await revokeUserSessions(user.organizationId, user.id, 'password_changed', context.sessionId);
  await recordAuditEvent(prisma, {
    organizationId: user.organizationId,
    actorType: 'user',
    actorId: user.id,
    action: SECURITY_AUDIT_ACTIONS.passwordChanged,
    entityType: 'user',
    entityId: user.id,
  });
}

export async function requestPasswordReset(
  context: AuthContext,
  targetUserId: string,
): Promise<{ token: string; expiresAt: string }> {
  const target = await withSqliteRetry(() =>
    prisma.user.findFirst({
      where: { id: targetUserId, organizationId: context.user.organizationId },
      include: { branchAccess: { select: { branchId: true } } },
    }),
  );
  if (!target) throw new SecurityError(404, 'not_found', 'User was not found');
  if (
    !context.allBranches &&
    !target.branchAccess.some((access) => context.branchIds.has(access.branchId)) &&
    !(target.defaultBranchId && context.branchIds.has(target.defaultBranchId))
  ) {
    throw new SecurityError(404, 'not_found', 'User was not found');
  }

  const token = randomToken(32);
  const expiresAt = new Date(Date.now() + getEnvironment().PASSWORD_RESET_TOKEN_MINUTES * 60_000);
  await withSqliteRetry(() =>
    prisma.passwordResetToken.create({
      data: {
        organizationId: target.organizationId,
        userId: target.id,
        tokenHash: hashToken(token),
        expiresAt,
      },
    }),
  );
  await revokeUserSessions(target.organizationId, target.id, 'password_reset_requested');
  await recordAuditEvent(prisma, {
    organizationId: target.organizationId,
    actorType: 'user',
    actorId: context.user.id,
    action: SECURITY_AUDIT_ACTIONS.passwordResetRequested,
    entityType: 'user',
    entityId: target.id,
  });
  return { token, expiresAt: expiresAt.toISOString() };
}

export async function resetPassword(token: string, newPassword: string): Promise<void> {
  const tokenHash = hashToken(token);
  const reset = await withSqliteRetry(() =>
    prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    }),
  );
  if (!reset || reset.usedAt || reset.expiresAt <= new Date() || !reset.user.isActive) {
    throw new SecurityError(
      400,
      'invalid_reset_token',
      'Password reset token is invalid or expired',
    );
  }
  assertPasswordPolicy(newPassword, { email: reset.user.email });
  const passwordHash = await hashPassword(newPassword);
  await prisma.$transaction([
    prisma.user.update({
      where: { id: reset.userId },
      data: {
        passwordHash,
        passwordChangedAt: new Date(),
        failedLoginCount: 0,
        lockedUntil: null,
        isLocked: false,
        lockedReason: null,
        lockedAt: null,
        mustChangePassword: true,
      },
    }),
    prisma.passwordResetToken.update({
      where: { id: reset.id },
      data: { usedAt: new Date() },
    }),
  ]);
  await revokeUserSessions(reset.organizationId, reset.userId, 'password_reset_completed');
  await recordAuditEvent(prisma, {
    organizationId: reset.organizationId,
    actorType: 'user',
    actorId: reset.userId,
    action: SECURITY_AUDIT_ACTIONS.passwordResetCompleted,
    entityType: 'user',
    entityId: reset.userId,
  });
}
