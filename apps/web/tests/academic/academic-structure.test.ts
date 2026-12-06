// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PrismaClient } from '@/src/generated/prisma/client';
import type { AuthContext } from '@/lib/security/session';
import { ensureSecurityPermissions } from '@/lib/security/permissions';
import {
  TEST_ORIGIN,
  authHeaders,
  createOrganization,
  createRole,
  createTestDatabase,
  createTestUser,
  loginUser,
  type TestDatabase,
} from '../security/helpers';

let database: TestDatabase;
let prisma: PrismaClient;
let organizationId: string;
let branchAId: string;
let branchBId: string;
let allBranchContext: AuthContext;
let branchAContext: AuthContext;
let stageId: string;
let gradeId: string;
let yearId: string;

async function contextFor(email: string): Promise<AuthContext> {
  const session = await loginUser(email);
  const { getSessionFromRequest } = await import('@/lib/security/session');
  const context = await getSessionFromRequest(
    new Request(`${TEST_ORIGIN}/admin`, {
      headers: authHeaders(session.session.token, session.session.csrfToken),
    }),
  );
  if (!context) throw new Error('Session context was not created');
  return context;
}

beforeAll(async () => {
  database = await createTestDatabase('academic-structure');
  prisma = database.prisma;
  const organization = await createOrganization(prisma, 'academic-test', 'A1');
  organizationId = organization.organizationId;
  branchAId = organization.branchId;
  await ensureSecurityPermissions(prisma);
  const permissions = await prisma.permission.findMany({ select: { code: true } });
  const role = await createRole(
    prisma,
    organizationId,
    'academic-administrator',
    permissions.map((permission) => permission.code),
  );
  await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: 'academic-admin@example.test',
    roleId: role.id,
    allBranches: true,
  });
  await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: 'academic-branch@example.test',
    roleId: role.id,
    allBranches: false,
  });
  allBranchContext = await contextFor('academic-admin@example.test');
  branchAContext = await contextFor('academic-branch@example.test');
});

afterAll(async () => {
  await database.close();
});

describe('academic structure service', () => {
  it('creates stages, grades, branches, years, terms, classrooms, sections, calendar settings', async () => {
    const academic = await import('@/lib/academic/service');
    const stage = await academic.createEducationalStage(allBranchContext, {
      code: 'primary',
      nameEn: 'Primary',
      nameAr: 'الابتدائي',
      displayOrder: 1,
    });
    stageId = stage.id;
    const grade = await academic.createGrade(allBranchContext, {
      stageId,
      code: 'G1',
      nameEn: 'Grade 1',
      nameAr: 'الصف الأول',
      displayOrder: 1,
    });
    gradeId = grade.id;

    const branch = await academic.createBranch(allBranchContext, {
      code: 'B2',
      nameEn: 'Second Branch',
      nameAr: 'الفرع الثاني',
      stageIds: [stageId],
    });
    branchBId = branch.id;
    expect(branch.stages.map((entry) => entry.id)).toContain(stageId);

    const year = await academic.createAcademicYear(allBranchContext, {
      name: '2026-2027',
      startsOn: new Date('2026-08-20T00:00:00.000Z'),
      endsOn: new Date('2027-06-20T00:00:00.000Z'),
      isActive: true,
    });
    yearId = year.id;
    expect(year.isActive).toBe(true);

    const term = await academic.createAcademicTerm(allBranchContext, {
      academicYearId: yearId,
      code: 'T1',
      nameEn: 'Term 1',
      nameAr: 'الفصل الأول',
      startsOn: new Date('2026-08-20T00:00:00.000Z'),
      endsOn: new Date('2026-12-20T00:00:00.000Z'),
      displayOrder: 1,
    });
    expect(term.academicYearId).toBe(yearId);

    await expect(
      academic.updateAcademicYear(allBranchContext, yearId, {
        endsOn: new Date('2026-10-01T00:00:00.000Z'),
      }),
    ).rejects.toMatchObject({ status: 409 });

    await expect(
      academic.createAcademicTerm(allBranchContext, {
        academicYearId: yearId,
        code: 'T1B',
        nameEn: 'Overlapping',
        nameAr: 'متقاطع',
        startsOn: new Date('2026-11-01T00:00:00.000Z'),
        endsOn: new Date('2027-01-15T00:00:00.000Z'),
      }),
    ).rejects.toMatchObject({ status: 409 });

    const classroom = await academic.createClassroom(allBranchContext, {
      branchId: branchBId,
      code: 'R101',
      nameEn: 'Room 101',
      nameAr: 'غرفة 101',
      capacity: 30,
    });
    const section = await academic.createSection(allBranchContext, {
      branchId: branchBId,
      academicYearId: yearId,
      gradeId,
      classroomId: classroom.id,
      code: 'G1-A',
      nameEn: 'Grade 1 A',
      nameAr: 'الصف الأول أ',
      capacity: 25,
    });
    expect(section.status).toBe('ACTIVE');
    expect(section.branchId).toBe(branchBId);

    await prisma.section.update({ where: { id: section.id }, data: { enrolledCount: 10 } });
    await expect(
      academic.updateSection(allBranchContext, section.id, { capacity: 5 }),
    ).rejects.toMatchObject({ status: 409 });

    const event = await academic.createCalendarEvent(allBranchContext, {
      branchId: null,
      academicYearId: yearId,
      titleEn: 'Opening day',
      titleAr: 'يوم الافتتاح',
      eventType: 'EVENT',
      startsOn: new Date('2026-08-20T00:00:00.000Z'),
      endsOn: new Date('2026-08-20T00:00:00.000Z'),
    });
    expect(event.branchId).toBeNull();

    const { updateAcademicSettingsSchema } = await import('@/lib/academic/schemas');
    const settingsInput = updateAcademicSettingsSchema.parse({
      branchId: branchBId,
      workingDays: ['0', '1', '2', '3', '4'],
      nameEn: 'Branch calendar',
      nameAr: 'تقويم الفرع',
    });
    expect(settingsInput.workingDays).toEqual([0, 1, 2, 3, 4]);
    const settings = await academic.updateAcademicSettings(allBranchContext, settingsInput);
    expect(settings.workingDays).toEqual([0, 1, 2, 3, 4]);

    const overview = await academic.listSections(allBranchContext, { pageSize: 10 });
    expect(overview.total).toBe(1);
    expect(overview.items[0]?.id).toBe(section.id);
  });

  it('keeps branch-scoped users inside their branch', async () => {
    const academic = await import('@/lib/academic/service');
    const visible = await academic.listSections(branchAContext, { pageSize: 10 });
    expect(visible.items.every((section) => section.branchId === branchAId)).toBe(true);
    expect(visible.items.some((section) => section.branchId === branchBId)).toBe(false);
    await expect(
      academic.createSection(branchAContext, {
        branchId: branchBId,
        academicYearId: yearId,
        gradeId,
        code: 'DENIED',
        nameEn: 'Denied',
        nameAr: 'مرفوض',
        capacity: 20,
      }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('rejects a grade move when sections already exist', async () => {
    const academic = await import('@/lib/academic/service');
    const otherStage = await academic.createEducationalStage(allBranchContext, {
      code: 'secondary',
      nameEn: 'Secondary',
      nameAr: 'الثانوي',
      displayOrder: 2,
    });
    await expect(
      academic.updateGrade(allBranchContext, gradeId, { stageId: otherStage.id }),
    ).rejects.toMatchObject({ status: 409 });
  });
});
