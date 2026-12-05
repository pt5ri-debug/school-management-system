import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('organization and branch scoping (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let organizationAId: string;
  let organizationBId: string;

  const suffix = randomUUID().slice(0, 8);
  const sharedBranchCode = `BR-${suffix}`;
  const sharedYearName = `2026-2027-${suffix}`;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);

    await prisma.currency.upsert({
      where: { code: 'USD' },
      update: {},
      create: {
        code: 'USD',
        nameEn: 'US Dollar',
        nameAr: 'دولار أمريكي',
        minorUnits: 2,
      },
    });

    const organizationA = await prisma.organization.create({
      data: {
        slug: `org-a-${suffix}`,
        nameEn: 'Organization A',
        nameAr: 'المؤسسة أ',
        baseCurrencyCode: 'USD',
      },
    });
    const organizationB = await prisma.organization.create({
      data: {
        slug: `org-b-${suffix}`,
        nameEn: 'Organization B',
        nameAr: 'المؤسسة ب',
        baseCurrencyCode: 'USD',
      },
    });

    organizationAId = organizationA.id;
    organizationBId = organizationB.id;
  });

  afterAll(async () => {
    if (prisma) {
      await prisma.organization.deleteMany({
        where: { id: { in: [organizationAId, organizationBId].filter(Boolean) } },
      });
    }
    if (app) {
      await app.close();
    }
  });

  it('allows the same branch code in different organizations', async () => {
    const branchA = await prisma.branch.create({
      data: {
        organizationId: organizationAId,
        code: sharedBranchCode,
        nameEn: 'Main Branch',
        nameAr: 'الفرع الرئيسي',
        stages: ['primary', 'secondary'],
      },
    });
    const branchB = await prisma.branch.create({
      data: {
        organizationId: organizationBId,
        code: sharedBranchCode,
        nameEn: 'Main Branch',
        nameAr: 'الفرع الرئيسي',
      },
    });

    expect(branchA.code).toBe(sharedBranchCode);
    expect(branchB.code).toBe(sharedBranchCode);
    expect(branchA.organizationId).not.toBe(branchB.organizationId);
  });

  it('rejects a duplicate branch code within the same organization', async () => {
    await expect(
      prisma.branch.create({
        data: {
          organizationId: organizationAId,
          code: sharedBranchCode,
          nameEn: 'Duplicate Branch',
          nameAr: 'فرع مكرر',
        },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('scopes academic year names per organization', async () => {
    const yearData = {
      name: sharedYearName,
      startsOn: new Date('2026-08-01T00:00:00.000Z'),
      endsOn: new Date('2027-06-30T00:00:00.000Z'),
    };

    await prisma.academicYear.create({
      data: { ...yearData, organizationId: organizationAId, isActive: true },
    });
    await prisma.academicYear.create({
      data: { ...yearData, organizationId: organizationBId },
    });

    await expect(
      prisma.academicYear.create({
        data: { ...yearData, organizationId: organizationAId },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('does not read or mutate a branch through another organization scope', async () => {
    const branchA = await prisma.branch.findFirst({
      where: { organizationId: organizationAId, code: sharedBranchCode },
    });
    if (!branchA) {
      throw new Error('Expected branch A to exist');
    }

    const crossTenantRead = await prisma.branch.findFirst({
      where: { organizationId: organizationBId, id: branchA.id },
    });
    expect(crossTenantRead).toBeNull();

    const crossTenantWrite = await prisma.branch.updateMany({
      where: { organizationId: organizationBId, id: branchA.id },
      data: { nameEn: 'Cross-tenant mutation' },
    });
    expect(crossTenantWrite.count).toBe(0);

    const unchanged = await prisma.branch.findUnique({ where: { id: branchA.id } });
    expect(unchanged?.nameEn).toBe('Main Branch');
  });
});
