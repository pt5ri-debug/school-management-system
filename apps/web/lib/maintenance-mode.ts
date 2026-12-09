import 'server-only';
import { prisma } from './db';
import { withSqliteRetry } from './sqlite-retry';

const CACHE_TTL_MS = 5000;
const cache = new Map<string, { expiresAt: number; value: ActiveMaintenance | null }>();

export interface ActiveMaintenance {
  id: string;
  organizationId: string;
  branchId: string | null;
  reason: string;
  startsAt: Date;
  expectedEndAt: Date | null;
  initiatedBy: string;
}

export async function getActiveMaintenanceWindow(
  organizationId: string,
  options: { useCache?: boolean } = {},
): Promise<ActiveMaintenance | null> {
  const useCache = options.useCache ?? true;
  const cached = cache.get(organizationId);
  if (useCache && cached && cached.expiresAt > Date.now()) return cached.value;
  let value: ActiveMaintenance | null = null;
  try {
    value = await withSqliteRetry(() =>
      prisma.maintenanceWindow.findFirst({
        where: { organizationId, status: 'ACTIVE' },
        select: {
          id: true,
          organizationId: true,
          branchId: true,
          reason: true,
          startsAt: true,
          expectedEndAt: true,
          initiatedBy: true,
        },
        orderBy: { startsAt: 'desc' },
      }),
    );
  } catch {
    value = null;
  }
  cache.set(organizationId, { expiresAt: Date.now() + CACHE_TTL_MS, value });
  return value;
}

export async function isMaintenanceModeActive(organizationId: string): Promise<boolean> {
  return (await getActiveMaintenanceWindow(organizationId)) !== null;
}

export function clearMaintenanceCache(): void {
  cache.clear();
}
