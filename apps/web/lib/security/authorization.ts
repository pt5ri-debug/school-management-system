import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { SecurityError } from './errors';
import { forbidden, unauthorized } from './http';
import { getSessionFromRequest, type AuthContext } from './session';
import { getActiveMaintenanceWindow } from '../maintenance-mode';

export function hasPermission(context: AuthContext, permission: string): boolean {
  return context.permissions.has(permission);
}

export function hasAnyPermission(context: AuthContext, permissions: readonly string[]): boolean {
  return permissions.some((permission) => context.permissions.has(permission));
}

export async function requireAuth(request: Request): Promise<AuthContext> {
  const context = await getSessionFromRequest(request);
  if (!context) throw unauthorized();
  await assertWritesAllowed(context, request);
  return context;
}

const MAINTENANCE_EXEMPT_PREFIXES = [
  '/api/v1/auth',
  '/api/v1/admin/monitoring',
  '/api/health',
  '/api/v1/status',
];

function maintenanceExempt(request: Request): boolean {
  try {
    const pathname = new URL(request.url).pathname;
    return MAINTENANCE_EXEMPT_PREFIXES.some((prefix) => pathname.startsWith(prefix));
  } catch {
    return false;
  }
}

async function assertWritesAllowed(context: AuthContext, request: Request): Promise<void> {
  const method = request.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return;
  if (maintenanceExempt(request)) return;
  const active = await getActiveMaintenanceWindow(context.user.organizationId);
  if (active) {
    throw new SecurityError(
      503,
      'maintenance_mode',
      'The system is in maintenance mode. New business transactions are temporarily unavailable.',
    );
  }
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
