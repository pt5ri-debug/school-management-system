import 'server-only';
import type { Prisma, PrismaClient } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { getEnvironment } from '../env';
import { withSqliteRetry } from '../sqlite-retry';
import { CSRF_COOKIE, SESSION_COOKIE } from './constants';
import { hashToken, randomToken } from './tokens';

const SESSION_TOUCH_INTERVAL_MS = 60_000;
const MAX_USER_AGENT_LENGTH = 512;

export interface SessionUserView {
  id: string;
  organizationId: string;
  email: string;
  nameEn: string;
  nameAr: string | null;
  category: string;
  mustChangePassword: boolean;
  defaultBranchId: string | null;
  personProfileId: string | null;
  isActive: boolean;
  allBranches: boolean;
  roles: string[];
  permissions: string[];
  branchIds: string[];
}

export interface AuthContext {
  sessionId: string;
  user: SessionUserView;
  permissions: Set<string>;
  roleCodes: Set<string>;
  branchIds: Set<string>;
  allBranches: boolean;
  csrfTokenHash: string;
  absoluteExpiresAt: Date;
}

export interface CreatedSession {
  sessionId: string;
  token: string;
  csrfToken: string;
  expiresAt: Date;
}

function cookieValue(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const [rawName, ...rawValue] = part.trim().split('=');
    if (rawName === name) {
      return decodeURIComponent(rawValue.join('='));
    }
  }
  return null;
}

export function getSessionToken(request: Request): string | null {
  return cookieValue(request.headers.get('cookie'), SESSION_COOKIE);
}

export function getCsrfCookie(request: Request): string | null {
  return cookieValue(request.headers.get('cookie'), CSRF_COOKIE);
}

export function getClientAddress(request: Request): string | null {
  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return (forwarded || request.headers.get('x-real-ip') || null)?.slice(0, 64) || null;
}

export function getUserAgent(request: Request): string | null {
  return request.headers.get('user-agent')?.slice(0, MAX_USER_AGENT_LENGTH) ?? null;
}

function sessionInclude() {
  return {
    user: {
      include: {
        roles: {
          include: {
            role: {
              include: {
                rolePermissions: { include: { permission: true } },
              },
            },
          },
        },
        branchAccess: true,
      },
    },
  } satisfies Prisma.SessionInclude;
}

type SessionWithUser = Prisma.SessionGetPayload<{ include: ReturnType<typeof sessionInclude> }>;

function contextFromSession(session: SessionWithUser): AuthContext {
  const activeRoles = session.user.roles.filter((userRole) => userRole.role.isActive);
  const roleCodes = new Set(activeRoles.map((userRole) => userRole.role.code));
  const permissions = new Set(
    activeRoles.flatMap((userRole) =>
      userRole.role.rolePermissions.map((rolePermission) => rolePermission.permission.code),
    ),
  );
  const branchIds = new Set(session.user.branchAccess.map((access) => access.branchId));

  return {
    sessionId: session.id,
    user: {
      id: session.user.id,
      organizationId: session.user.organizationId,
      email: session.user.email,
      nameEn: session.user.nameEn,
      nameAr: session.user.nameAr,
      category: session.user.category,
      mustChangePassword: session.user.mustChangePassword,
      defaultBranchId: session.user.defaultBranchId,
      personProfileId: session.user.personProfileId,
      isActive: session.user.isActive,
      allBranches: session.user.allBranches,
      roles: [...roleCodes],
      permissions: [...permissions],
      branchIds: [...branchIds],
    },
    permissions,
    roleCodes,
    branchIds,
    allBranches: session.user.allBranches,
    csrfTokenHash: session.csrfTokenHash,
    absoluteExpiresAt: session.absoluteExpiresAt,
  };
}

export async function loadSessionByToken(token: string): Promise<AuthContext | null> {
  const tokenHash = hashToken(token);
  const session = await withSqliteRetry(() =>
    prisma.session.findUnique({
      where: { tokenHash },
      include: sessionInclude(),
    }),
  );
  if (!session) return null;

  const now = new Date();
  if (
    session.revokedAt ||
    session.idleExpiresAt <= now ||
    session.absoluteExpiresAt <= now ||
    !session.user.isActive ||
    session.user.isLocked
  ) {
    await revokeSessionById(
      session.id,
      session.user.isLocked
        ? 'account_locked'
        : session.user.isActive
          ? 'expired'
          : 'account_disabled',
    ).catch(() => undefined);
    return null;
  }

  if (now.getTime() - session.lastSeenAt.getTime() > SESSION_TOUCH_INTERVAL_MS) {
    const idleExpiresAt = new Date(
      Math.min(
        now.getTime() + getEnvironment().SESSION_IDLE_MINUTES * 60_000,
        session.absoluteExpiresAt.getTime(),
      ),
    );
    await withSqliteRetry(() =>
      prisma.session.update({
        where: { id: session.id },
        data: { lastSeenAt: now, idleExpiresAt },
      }),
    );
  }

  return contextFromSession(session);
}

export async function getSessionFromRequest(request: Request): Promise<AuthContext | null> {
  const token = getSessionToken(request);
  return token ? loadSessionByToken(token) : null;
}

export async function createSession(
  userId: string,
  organizationId: string,
  request: Request,
  existingToken?: string | null,
): Promise<CreatedSession> {
  if (existingToken) {
    await revokeSessionByToken(existingToken, 'rotated').catch(() => undefined);
  }

  const env = getEnvironment();
  const token = randomToken(32);
  const csrfToken = randomToken(32);
  const now = new Date();
  const absoluteExpiresAt = new Date(now.getTime() + env.SESSION_ABSOLUTE_HOURS * 3_600_000);
  const idleExpiresAt = new Date(
    Math.min(now.getTime() + env.SESSION_IDLE_MINUTES * 60_000, absoluteExpiresAt.getTime()),
  );

  const session = await withSqliteRetry(() =>
    prisma.session.create({
      data: {
        organizationId,
        userId,
        tokenHash: hashToken(token),
        csrfTokenHash: hashToken(csrfToken),
        idleExpiresAt,
        absoluteExpiresAt,
        ipAddress: getClientAddress(request),
        userAgent: getUserAgent(request),
      },
    }),
  );

  return { sessionId: session.id, token, csrfToken, expiresAt: absoluteExpiresAt };
}

export async function revokeSessionByToken(token: string, reason: string): Promise<void> {
  const tokenHash = hashToken(token);
  await withSqliteRetry(() =>
    prisma.session.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: reason },
    }),
  );
}

export async function revokeSessionById(sessionId: string, reason: string): Promise<void> {
  await withSqliteRetry(() =>
    prisma.session.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: reason },
    }),
  );
}

export async function revokeUserSessions(
  organizationId: string,
  userId: string,
  reason: string,
  exceptSessionId?: string,
): Promise<number> {
  const result = await withSqliteRetry(() =>
    prisma.session.updateMany({
      where: {
        organizationId,
        userId,
        revokedAt: null,
        ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}),
      },
      data: { revokedAt: new Date(), revokedReason: reason },
    }),
  );
  return result.count;
}

export async function listSessionsForUser(
  organizationId: string,
  userId: string,
): Promise<
  Array<{
    id: string;
    createdAt: string;
    lastSeenAt: string;
    idleExpiresAt: string;
    absoluteExpiresAt: string;
    revokedAt: string | null;
    ipAddress: string | null;
    userAgent: string | null;
  }>
> {
  const sessions = await withSqliteRetry(() =>
    prisma.session.findMany({
      where: { organizationId, userId },
      orderBy: { createdAt: 'desc' },
      take: 100,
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
  }));
}

export type { PrismaClient };
