// @vitest-environment node
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '@/src/generated/prisma/client';
import { applyAllMigrations } from './apply-migrations';

let tempDir: string;
let databasePath: string;
let prisma: PrismaClient;
let organizationAId: string;
let organizationBId: string;
let branchAId: string;
let branchBId: string;
const suffix = Math.random().toString(36).slice(2, 10);

beforeAll(async () => {
  tempDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'sms-db-integrity-'));
  databasePath = path.join(tempDir, 'school.db');
  process.env.DATABASE_URL = `file:${databasePath}`;
  process.env.UPLOAD_DIR = path.join(tempDir, 'uploads');
  process.env.BACKUP_DIR = path.join(tempDir, 'backups');
  applyAllMigrations(databasePath);
  vi.resetModules();
  ({ prisma } = await import('@/lib/db'));

  await prisma.currency.createMany({
    data: [
      { code: 'USD', nameEn: 'US Dollar', nameAr: 'دولار أمريكي', minorUnits: 2 },
      { code: 'SAR', nameEn: 'Saudi Riyal', nameAr: 'ريال سعودي', minorUnits: 2 },
    ],
  });
  const organizationA = await prisma.organization.create({
    data: {
      slug: `integrity-a-${suffix}`,
      nameEn: 'Integrity A',
      nameAr: 'السلامة أ',
      baseCurrencyCode: 'USD',
    },
  });
  const organizationB = await prisma.organization.create({
    data: {
      slug: `integrity-b-${suffix}`,
      nameEn: 'Integrity B',
      nameAr: 'السلامة ب',
      baseCurrencyCode: 'USD',
    },
  });
  organizationAId = organizationA.id;
  organizationBId = organizationB.id;
  branchAId = (
    await prisma.branch.create({
      data: {
        organizationId: organizationAId,
        code: `A-${suffix}`,
        nameEn: 'A Branch',
        nameAr: 'فرع أ',
      },
    })
  ).id;
  branchBId = (
    await prisma.branch.create({
      data: {
        organizationId: organizationBId,
        code: `B-${suffix}`,
        nameEn: 'B Branch',
        nameAr: 'فرع ب',
      },
    })
  ).id;
});

afterAll(async () => {
  if (prisma) await prisma.$disconnect();
  if (tempDir) await fsp.rm(tempDir, { recursive: true, force: true });
});

describe('database integrity constraints', () => {
  it('rejects an attachment whose branch belongs to another organization', async () => {
    await expect(
      prisma.attachment.create({
        data: {
          organizationId: organizationAId,
          branchId: branchBId,
          originalName: 'cross-org.txt',
          storedName: `cross-org-${suffix}.txt`,
          mimeType: 'text/plain',
          sizeBytes: 1,
          sha256: 'a'.repeat(64),
          storagePath: `cross-org-${suffix}.txt`,
        },
      }),
    ).rejects.toThrow();
  });

  it('rejects an audit row whose branch belongs to another organization', async () => {
    await expect(
      prisma.auditLog.create({
        data: {
          organizationId: organizationAId,
          branchId: branchBId,
          action: 'cross-org.audit',
          entityType: 'test',
        },
      }),
    ).rejects.toThrow();
  });

  it('rejects an academic year whose end date is not after its start date', async () => {
    await expect(
      prisma.academicYear.create({
        data: {
          organizationId: organizationAId,
          name: `invalid-dates-${suffix}`,
          startsOn: new Date('2027-06-30T00:00:00.000Z'),
          endsOn: new Date('2026-08-01T00:00:00.000Z'),
        },
      }),
    ).rejects.toThrow();
  });

  it('allows only one active academic year per organization', async () => {
    await prisma.academicYear.create({
      data: {
        organizationId: organizationAId,
        name: `active-one-${suffix}`,
        startsOn: new Date('2026-08-01T00:00:00.000Z'),
        endsOn: new Date('2027-06-30T00:00:00.000Z'),
        isActive: true,
      },
    });
    await expect(
      prisma.academicYear.create({
        data: {
          organizationId: organizationAId,
          name: `active-two-${suffix}`,
          startsOn: new Date('2027-08-01T00:00:00.000Z'),
          endsOn: new Date('2028-06-30T00:00:00.000Z'),
          isActive: true,
        },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
    await expect(
      prisma.academicYear.create({
        data: {
          organizationId: organizationBId,
          name: `active-b-${suffix}`,
          startsOn: new Date('2026-08-01T00:00:00.000Z'),
          endsOn: new Date('2027-06-30T00:00:00.000Z'),
          isActive: true,
        },
      }),
    ).resolves.toBeTruthy();
  });

  it('keeps audit history append-only', async () => {
    const audit = await prisma.auditLog.create({
      data: {
        organizationId: organizationAId,
        branchId: branchAId,
        action: 'append-only.test',
        entityType: 'test',
      },
    });
    await expect(
      prisma.auditLog.update({
        where: { id: audit.id },
        data: { action: 'mutated' },
      }),
    ).rejects.toThrow();
    await expect(prisma.auditLog.delete({ where: { id: audit.id } })).rejects.toThrow();
  });

  it('stores exact exchange-rate text and rejects invalid or duplicate rates', async () => {
    const effectiveFrom = new Date('2026-12-01T00:00:00.000Z');
    const rate = await prisma.exchangeRate.create({
      data: {
        organizationId: organizationAId,
        baseCurrencyCode: 'USD',
        quoteCurrencyCode: 'SAR',
        rate: '3.7500',
        effectiveFrom,
        source: 'manual-test',
      },
    });
    expect(rate.rate).toBe('3.7500');

    await expect(
      prisma.exchangeRate.create({
        data: {
          organizationId: organizationAId,
          baseCurrencyCode: 'USD',
          quoteCurrencyCode: 'SAR',
          rate: '3.7500',
          effectiveFrom,
        },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });

    for (const invalidRate of ['0', '1e3', '1.2.3', '-1']) {
      await expect(
        prisma.exchangeRate.create({
          data: {
            organizationId: organizationAId,
            baseCurrencyCode: 'USD',
            quoteCurrencyCode: 'SAR',
            rate: invalidRate,
            effectiveFrom: new Date('2027-01-01T00:00:00.000Z'),
          },
        }),
      ).rejects.toThrow();
    }

    await expect(
      prisma.exchangeRate.create({
        data: {
          organizationId: organizationAId,
          baseCurrencyCode: 'USD',
          quoteCurrencyCode: 'USD',
          rate: '1.0000',
          effectiveFrom: new Date('2027-01-01T00:00:00.000Z'),
        },
      }),
    ).rejects.toThrow();

    await expect(
      prisma.exchangeRate.create({
        data: {
          organizationId: organizationAId,
          baseCurrencyCode: 'USD',
          quoteCurrencyCode: 'SAR',
          rate: '3.8000',
          effectiveFrom: new Date('2027-02-01T00:00:00.000Z'),
          effectiveTo: new Date('2027-01-01T00:00:00.000Z'),
        },
      }),
    ).rejects.toThrow();
  });

  it('rolls back multi-step writes when the transaction fails', async () => {
    const code = `rollback-${suffix}`;
    await expect(
      prisma.$transaction(async (tx) => {
        await tx.branch.create({
          data: {
            organizationId: organizationAId,
            code,
            nameEn: 'Rollback',
            nameAr: 'تراجع',
          },
        });
        throw new Error('forced rollback');
      }),
    ).rejects.toThrow('forced rollback');
    await expect(
      prisma.branch.findFirst({ where: { organizationId: organizationAId, code } }),
    ).resolves.toBeNull();
  });

  it('passes SQLite integrity and foreign-key checks after the tests', async () => {
    const raw = new Database(databasePath, { readonly: true });
    try {
      expect(raw.pragma('integrity_check', { simple: true })).toBe('ok');
      expect(raw.pragma('foreign_key_check')).toEqual([]);
    } finally {
      raw.close();
    }
  });
});
