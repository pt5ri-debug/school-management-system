import 'server-only';
import type { Prisma, PrismaClient } from '@/src/generated/prisma/client';
import { SECURITY_PERMISSIONS } from './constants';

type PermissionClient = Pick<PrismaClient, 'permission'> | Prisma.TransactionClient;

export async function ensureSecurityPermissions(client: PermissionClient): Promise<void> {
  for (const permission of SECURITY_PERMISSIONS) {
    await client.permission.upsert({
      where: { code: permission.code },
      create: {
        code: permission.code,
        module: permission.module,
        action: permission.action,
        scope: permission.scope,
        nameEn: permission.nameEn,
        nameAr: permission.nameAr,
        description: permission.description,
      },
      update: {
        module: permission.module,
        action: permission.action,
        scope: permission.scope,
        nameEn: permission.nameEn,
        nameAr: permission.nameAr,
        description: permission.description,
      },
    });
  }
}
