import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import {
  DEFAULT_FACILITY_TYPES,
  DEFAULT_MAINTENANCE_CATEGORIES,
  DEFAULT_MAINTENANCE_PRIORITIES,
} from './constants';

export async function ensureFacilityCatalogs(context: AuthContext): Promise<void> {
  const organizationId = context.user.organizationId;
  await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const typeCount = await tx.facilityType.count({ where: { organizationId } });
      if (typeCount === 0) {
        await tx.facilityType.createMany({
          data: DEFAULT_FACILITY_TYPES.map(([code, nameEn, nameAr, category]) => ({
            organizationId,
            code,
            nameEn,
            nameAr,
            category,
            createdBy: context.user.id,
          })),
        });
      }
      const categoryCount = await tx.maintenanceCategory.count({ where: { organizationId } });
      if (categoryCount === 0) {
        await tx.maintenanceCategory.createMany({
          data: DEFAULT_MAINTENANCE_CATEGORIES.map(([code, nameEn, nameAr, isSafetyCritical]) => ({
            organizationId,
            code,
            nameEn,
            nameAr,
            isSafetyCritical,
            createdBy: context.user.id,
          })),
        });
      }
      const priorityCount = await tx.maintenancePriority.count({ where: { organizationId } });
      if (priorityCount === 0) {
        await tx.maintenancePriority.createMany({
          data: DEFAULT_MAINTENANCE_PRIORITIES.map(
            ([code, nameEn, nameAr, level, color, responseHours]) => ({
              organizationId,
              code,
              nameEn,
              nameAr,
              level,
              color,
              responseHours,
              createdBy: context.user.id,
            }),
          ),
        });
      }
    }),
  );
}
