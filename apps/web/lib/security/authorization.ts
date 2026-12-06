import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { SecurityError } from './errors';
import { forbidden, unauthorized } from './http';
import { getSessionFromRequest, type AuthContext } from './session';

export function hasPermission(context: AuthContext, permission: string): boolean {
  return context.permissions.has(permission);
}

export function hasAnyPermission(context: AuthContext, permissions: readonly string[]): boolean {
  return permissions.some((permission) => context.permissions.has(permission));
}

export async function requireAuth(request: Request): Promise<AuthContext> {
  const context = await getSessionFromRequest(request);
  if (!context) throw unauthorized();
  return context;
}

export async function requirePermission(
  request: Request,
  permission: string,
): Promise<AuthContext> {
  const context = await requireAuth(request);
  if (context.user.mustChangePassword) {
    throw new SecurityError(
      403,
      'password_change_required',
      'A password change is required before this action',
    );
  }
  if (!hasPermission(context, permission)) throw forbidden();
  return context;
}

export async function requireAnyPermission(
  request: Request,
  permissions: readonly string[],
): Promise<AuthContext> {
  const context = await requireAuth(request);
  if (context.user.mustChangePassword) {
    throw new SecurityError(
      403,
      'password_change_required',
      'A password change is required before this action',
    );
  }
  if (!hasAnyPermission(context, permissions)) throw forbidden();
  return context;
}

export function canAccessBranch(
  context: AuthContext,
  branchId: string | null | undefined,
): boolean {
  if (!branchId) return true;
  return context.allBranches || context.branchIds.has(branchId);
}

export async function assertBranchAccess(
  context: AuthContext,
  branchId: string | null | undefined,
): Promise<void> {
  if (!branchId) return;
  const branch = await withSqliteRetry(() =>
    prisma.branch.findFirst({
      where: { id: branchId, organizationId: context.user.organizationId },
      select: { id: true },
    }),
  );
  if (!branch) {
    throw new SecurityError(404, 'not_found', 'Branch was not found');
  }
  if (!context.allBranches && !context.branchIds.has(branchId)) {
    throw forbidden('You do not have access to this branch');
  }
}

export function assertCanGrantPermissions(
  context: AuthContext,
  permissionCodes: readonly string[],
): void {
  const missing = permissionCodes.filter((permission) => !context.permissions.has(permission));
  if (missing.length > 0) {
    throw forbidden('You cannot grant permissions you do not hold');
  }
}

export function assertCanManageAllBranches(context: AuthContext): void {
  if (!context.allBranches) {
    throw forbidden('You cannot grant all-branch access');
  }
}
