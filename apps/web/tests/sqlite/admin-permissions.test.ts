// @vitest-environment node
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '@/src/generated/prisma/client';
import { applyAllMigrations } from './apply-migrations';

const repairMigration = path.join(
  process.cwd(),
  'prisma',
  'migrations',
  '20261208150000_restore_admin_permissions',
  'migration.sql',
);

let tempDir: string;
let prisma: PrismaClient;
let administratorRoleId: string;
let staffRoleId: string;

beforeAll(async () => {
  tempDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'sms-admin-permissions-'));
  const databasePath = path.join(tempDir, 'school.db');
  process.env.DATABASE_URL = `file:${databasePath}`;
  process.env.UPLOAD_DIR = path.join(tempDir, 'uploads');
  process.env.BACKUP_DIR = path.join(tempDir, 'backups');
  applyAllMigrations(databasePath);
  vi.resetModules();
  ({ prisma } = await import('@/lib/db'));

  await prisma.currency.create({
    data: { code: 'USD', nameEn: 'US Dollar', nameAr: 'دولار', minorUnits: 2 },
  });
  const organization = await prisma.organization.create({
    data: {
      slug: 'admin-permission-repair',
      nameEn: 'Admin Permission Repair',
      nameAr: 'إصلاح صلاحيات المدير',
      baseCurrencyCode: 'USD',
    },
  });
  const administrator = await prisma.role.create({
    data: {
      organizationId: organization.id,
      code: 'administrator',
      nameEn: 'Administrator',
      nameAr: 'مدير النظام',
      isSystem: true,
    },
  });
  const staff = await prisma.role.create({
    data: {
      organizationId: organization.id,
      code: 'staff',
      nameEn: 'Staff',
      nameAr: 'الموظفون',
      isSystem: true,
    },
  });
  administratorRoleId = administrator.id;
  staffRoleId = staff.id;

  const permission = await prisma.permission.findFirstOrThrow();
  await prisma.rolePermission.create({
    data: { roleId: administratorRoleId, permissionId: permission.id },
  });
});

afterAll(async () => {
  if (prisma) await prisma.$disconnect();
  if (tempDir) await fsp.rm(tempDir, { recursive: true, force: true });
});

describe('administrator permission repair migration', () => {
  it('grants every permission to an existing administrator role without changing other roles', async () => {
    const sql = await fsp.readFile(repairMigration, 'utf8');
    await prisma.$executeRawUnsafe(sql);

    const totalPermissions = await prisma.permission.count();
    expect(await prisma.rolePermission.count({ where: { roleId: administratorRoleId } })).toBe(
      totalPermissions,
    );
    expect(await prisma.rolePermission.count({ where: { roleId: staffRoleId } })).toBe(0);
  });

  it('is idempotent', async () => {
    const sql = await fsp.readFile(repairMigration, 'utf8');
    await prisma.$executeRawUnsafe(sql);
    const totalPermissions = await prisma.permission.count();
    expect(await prisma.rolePermission.count({ where: { roleId: administratorRoleId } })).toBe(
      totalPermissions,
    );
  });
});
