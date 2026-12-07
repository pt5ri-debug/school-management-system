import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { assertBranchAccess, hasAnyPermission, hasPermission } from '../security/authorization';
import { SecurityError } from '../security/errors';
import type { AuthContext } from '../security/session';

export function forbidden(
  message = 'You do not have permission to perform this action',
): SecurityError {
  return new SecurityError(403, 'forbidden', message);
}

export function notFound(message: string): SecurityError {
  return new SecurityError(404, 'not_found', message);
}

export function conflict(message: string): SecurityError {
  return new SecurityError(409, 'conflict', message);
}

export function badRequest(message: string): SecurityError {
  return new SecurityError(400, 'invalid_request', message);
}

export function requirePermission(context: AuthContext, permission: string): void {
  if (!hasPermission(context, permission)) throw forbidden();
}

export function requireAnyPermission(context: AuthContext, permissions: readonly string[]): void {
  if (!hasAnyPermission(context, permissions)) throw forbidden();
}

export function requireAllBranches(context: AuthContext): void {
  if (!context.allBranches) {
    throw forbidden('This organization-wide action requires all-branch access');
  }
}

export function handleWriteError(error: unknown, fallback: string): never {
  const message = error instanceof Error ? error.message : '';
  if (message.includes('UNIQUE constraint failed') || message.includes('Unique constraint')) {
    throw conflict('A record with the same code or name already exists in this scope');
  }
  if (message.includes('FOREIGN KEY constraint failed')) {
    throw conflict('A related record does not belong to this organization or branch');
  }
  if (error instanceof SecurityError) throw error;
  console.error('Exam write failed without exposing internal details.');
  throw new SecurityError(500, 'server_error', fallback);
}

export async function assertExamBranch(context: AuthContext, branchId: string): Promise<void> {
  await assertBranchAccess(context, branchId);
}

export async function getSectionContext(context: AuthContext, sectionId: string) {
  const section = await withSqliteRetry(() =>
    prisma.section.findFirst({
      where: { id: sectionId, organizationId: context.user.organizationId },
      include: { branch: true, academicYear: true, grade: true },
    }),
  );
  if (!section) throw notFound('Section was not found');
  await assertBranchAccess(context, section.branchId);
  return section;
}

export function centsToDisplay(value: number | null | undefined, precision = 2): string | null {
  if (value === null || value === undefined) return null;
  const factor = 10 ** precision;
  const scaled = Math.round(value / (100 / factor));
  const whole = Math.trunc(scaled / factor);
  const fraction = Math.abs(scaled % factor);
  if (precision === 0) return String(whole);
  return `${whole}.${String(fraction).padStart(precision, '0')}`;
}

export function percentageBasisPoints(scoreCenti: number, maxCenti: number): number {
  if (maxCenti <= 0) return 0;
  return Math.round((scoreCenti * 10000) / maxCenti);
}
