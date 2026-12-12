// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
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
import { ALL_REGISTRATION_FIELD_BY_ORDER } from '@/lib/admissions/registration-fields';

let database: TestDatabase;
let prisma: PrismaClient;
let organizationId: string;
let branchAId: string;
let branchBId: string;
let yearId: string;
let gradeId: string;
let sectionId: string;
let allContext: AuthContext;
let branchAContext: AuthContext;
let noForceContext: AuthContext;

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

function validRow(overrides: Record<string, string> = {}): Record<string, string> {
  return {
    schoolStudentCode: 'SCH-IMP-1001',
    gradeId: 'الصف الأول',
    studentName: 'طالب استيراد اختبار',
    nationalId: '30101011234567',
    studentCode: 'STD-IMP-1001',
    registrationNumber: 'REG-IMP-1001',
    nonEgyptianBirthDate: '',
    placeOfBirth: 'القاهرة',
    originalNationality: 'مصري',
    countryComingFrom: 'مصر',
    otherNationality: '',
    religion: 'الإسلام',
    gender: 'MALE',
    registrationType: 'جديد',
    inclusionStatus: 'غير مدمج',
    educationalGovernorate: 'القاهرة',
    guardianshipReason: '',
    fatherName: 'أحمد الأب',
    fatherNationalId: '',
    fatherQualification: 'بكالوريوس',
    fatherOccupation: 'مهندس',
    fatherPhone: '01000000001',
    fatherAddress: 'القاهرة',
    motherName: 'منى الأم',
    motherNationalId: '',
    motherQualification: 'بكالوريوس',
    motherOccupation: 'طبيبة',
    motherPhone: '01000000002',
    motherAddress: 'القاهرة',
    guardianName: 'أحمد الأب',
    guardianRelationship: 'الأب',
    guardianNationalId: '',
    guardianQualification: 'بكالوريوس',
    guardianOccupation: 'مهندس',
    guardianPhone: '01000000001',
    guardianAddress: 'القاهرة',
    chronicDiseases: 'لا يوجد',
    enrollmentDate: '2026-09-01',
    enrollmentRegistrationType: 'جديد',
    enrollmentNote: 'ملاحظة استيراد',
    foreignLanguage: 'الإنجليزية',
    secondLanguage: 'الفرنسية',
    sectionId: 'الصف الأول أ',
    exemptions: '',
    specialization: '',
    phone: '01000000009',
    email: 'student1001@example.test',
    address: 'القاهرة - مدينة نصر',
    previousSchool: 'مدرسة النور',
    enrollmentType: 'NEW',
    guardianEmail: 'guardian1001@example.test',
    notes: 'ملاحظات استيراد إضافية',
    ...overrides,
  };
}

async function workbookFileWithHeaders(
  headers: string[],
  rows: Array<Record<string, string>>,
): Promise<File> {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('Students');
  worksheet.addRow(headers);
  for (const row of rows) {
    worksheet.addRow(ALL_REGISTRATION_FIELD_BY_ORDER.map((field) => row[field.key] ?? ''));
  }
  const buffer = await workbook.xlsx.writeBuffer();
  return new File([buffer as ArrayBuffer], 'students.xlsx', {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

async function workbookFile(rows: Array<Record<string, string>>): Promise<File> {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('Students');
  worksheet.addRow(ALL_REGISTRATION_FIELD_BY_ORDER.map((field) => field.labelAr));
  for (const row of rows) {
    worksheet.addRow(ALL_REGISTRATION_FIELD_BY_ORDER.map((field) => row[field.key] ?? ''));
  }
  const buffer = await workbook.xlsx.writeBuffer();
  return new File([buffer as ArrayBuffer], 'students.xlsx', {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

beforeAll(async () => {
  database = await createTestDatabase('registration-import');
  prisma = database.prisma;
  const organization = await createOrganization(prisma, 'registration-import', 'A1');
  organizationId = organization.organizationId;
  branchAId = organization.branchId;
  await ensureSecurityPermissions(prisma);
  const permissions = await prisma.permission.findMany({ select: { code: true } });
  const role = await createRole(
    prisma,
    organizationId,
    'registration-import-administrator',
    permissions.map((permission) => permission.code),
  );
  await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: 'registration-import-admin@example.test',
    roleId: role.id,
    allBranches: true,
  });
  await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: 'registration-import-branch@example.test',
    roleId: role.id,
    allBranches: false,
  });
  const noForceRole = await createRole(
    prisma,
    organizationId,
    'registration-import-no-force',
    permissions
      .map((permission) => permission.code)
      .filter((code) => code !== 'student.import.force'),
  );
  await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: 'registration-import-no-force@example.test',
    roleId: noForceRole.id,
    allBranches: true,
  });
  allContext = await contextFor('registration-import-admin@example.test');
  branchAContext = await contextFor('registration-import-branch@example.test');
  noForceContext = await contextFor('registration-import-no-force@example.test');

  const academic = await import('@/lib/academic/service');
  const stage = await academic.createEducationalStage(allContext, {
    code: 'primary',
    nameEn: 'Primary',
    nameAr: 'الابتدائي',
    displayOrder: 1,
  });
  const grade = await academic.createGrade(allContext, {
    stageId: stage.id,
    code: 'G1',
    nameEn: 'Grade 1',
    nameAr: 'الصف الأول',
    displayOrder: 1,
  });
  gradeId = grade.id;
  const branchB = await academic.createBranch(allContext, {
    code: 'B2',
    nameEn: 'Branch B',
    nameAr: 'الفرع ب',
    stageIds: [stage.id],
  });
  branchBId = branchB.id;
  await prisma.branchStage.upsert({
    where: { branchId_stageId: { branchId: branchAId, stageId: stage.id } },
    create: { organizationId, branchId: branchAId, stageId: stage.id },
    update: {},
  });
  const year = await academic.createAcademicYear(allContext, {
    name: '2026-2027',
    startsOn: new Date('2026-08-20T00:00:00.000Z'),
    endsOn: new Date('2027-06-20T00:00:00.000Z'),
    isActive: true,
  });
  yearId = year.id;
  const section = await academic.createSection(allContext, {
    branchId: branchAId,
    academicYearId: yearId,
    gradeId,
    code: 'G1-A',
    nameEn: 'Grade 1 A',
    nameAr: 'الصف الأول أ',
    capacity: 10,
  });
  sectionId = section.id;
  await academic.createSection(allContext, {
    branchId: branchBId,
    academicYearId: yearId,
    gradeId,
    code: 'G1-B',
    nameEn: 'Grade 1 B',
    nameAr: 'الصف الأول ب',
    capacity: 5,
  });
  const settings = await import('@/lib/admissions/settings');
  await settings.updateAdmissionSettings(allContext, { requireDocumentsForApproval: false });
  const shared = await import('@/lib/admissions/shared');
  await shared.ensureDocumentCategories(prisma, organizationId);
});

afterAll(async () => {
  await database.close();
});

describe('student registration Excel import', () => {
  it('builds a template containing every field and both registration type headers', async () => {
    const { buildStudentRegistrationTemplate } = await import('@/lib/admissions/import-template');
    const buffer = await buildStudentRegistrationTemplate(allContext, {
      branchId: branchAId,
      academicYearId: yearId,
    });
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
    const worksheet = workbook.getWorksheet('Students');
    expect(worksheet).toBeTruthy();
    const headers = ALL_REGISTRATION_FIELD_BY_ORDER.map((field) =>
      String(worksheet?.getRow(1).getCell(field.order).value ?? ''),
    );
    expect(headers).toHaveLength(52);
    expect(headers.filter((header) => header === 'نوع القيد')).toHaveLength(2);
    expect(workbook.getWorksheet('Instructions')).toBeTruthy();
    expect(workbook.getWorksheet('Sample')).toBeTruthy();
  });

  it('previews, validates, deduplicates, and imports rows in one confirmation', async () => {
    const { previewStudentImport, confirmStudentImport, buildStudentImportResults } =
      await import('@/lib/admissions/import');
    const file = await workbookFile([
      validRow(),
      validRow({ studentName: 'طالب مكرر', studentCode: 'STD-IMP-1002' }),
      validRow({ studentName: '', nationalId: '', studentCode: 'STD-IMP-1003' }),
    ]);
    const preview = await previewStudentImport(allContext, {
      file,
      branchId: branchAId,
      academicYearId: yearId,
    });
    expect(preview.batch.totalRows).toBe(3);
    expect(preview.batch.validRows).toBe(1);
    expect(preview.batch.duplicateRows).toBe(1);
    expect(preview.batch.invalidRows).toBe(1);
    expect(preview.rows.find((row) => row.rowNumber === 2)?.status).toBe('VALID');
    expect(preview.rows.find((row) => row.rowNumber === 3)?.status).toBe('DUPLICATE');
    expect(preview.rows.find((row) => row.rowNumber === 4)?.status).toBe('INVALID');

    const result = await confirmStudentImport(allContext, {
      batchId: preview.batch.id,
      duplicateStrategy: 'SKIP',
    });
    expect(result.batch.status).toBe('PARTIAL');
    expect(result.batch.importedRows).toBe(1);
    expect(result.batch.skippedRows).toBe(1);
    expect(result.batch.failedRows).toBe(1);
    expect(result.rows.find((row) => row.rowNumber === 2)?.status).toBe('IMPORTED');
    expect(result.rows.find((row) => row.rowNumber === 3)?.status).toBe('SKIPPED');

    const student = await prisma.student.findFirstOrThrow({
      where: { organizationId, nationalId: '30101011234567' },
      include: {
        personProfile: {
          include: {
            studentLinks: { include: { guardian: { include: { guardianRecord: true } } } },
          },
        },
        enrollments: true,
      },
    });
    expect(student.schoolStudentCode).toBe('SCH-IMP-1001');
    expect(student.registrationType).toBe('جديد');
    expect(student.chronicDiseases).toBe('لا يوجد');
    expect(student.phone).toBe('01000000009');
    expect(student.email).toBe('student1001@example.test');
    expect(student.address).toBe('القاهرة - مدينة نصر');
    expect(student.previousSchool).toBe('مدرسة النور');
    expect(student.personProfile.nameAr).toBe('طالب استيراد اختبار');
    expect(student.personProfile.studentLinks).toHaveLength(2);
    const primary = student.personProfile.studentLinks.find((link) => link.isPrimary);
    expect(primary?.relationship).toBe('الأب');
    expect(primary?.guardian.guardianRecord?.qualification).toBe('بكالوريوس');
    expect(primary?.guardian.guardianRecord?.email).toBe('guardian1001@example.test');
    const enrollment = student.enrollments[0];
    expect(enrollment?.sectionId).toBe(sectionId);
    expect(enrollment?.enrollmentType).toBe('NEW');
    expect(enrollment?.foreignLanguage).toBe('الإنجليزية');
    expect(enrollment?.secondLanguage).toBe('الفرنسية');
    expect(enrollment?.enrollmentRegistrationType).toBe('جديد');
    expect(enrollment?.enrollmentNote).toBe('ملاحظة استيراد');

    const report = await buildStudentImportResults(allContext, preview.batch.id);
    expect(report.buffer.byteLength).toBeGreaterThan(0);
    const reportWorkbook = new ExcelJS.Workbook();
    await reportWorkbook.xlsx.load(report.buffer as unknown as ArrayBuffer);
    expect(reportWorkbook.getWorksheet('Rows')?.rowCount).toBe(4);
  });

  it('imports template grade and section labels with guardian qualifications and languages', async () => {
    const { previewStudentImport, confirmStudentImport } = await import('@/lib/admissions/import');
    const file = await workbookFile([
      validRow({
        gradeId: 'الصف الأول (G1)',
        sectionId: 'الصف الأول أ (G1-A) - الصف الأول',
        schoolStudentCode: 'SCH-TPL-1001',
        nationalId: '30101011234592',
        studentCode: 'STD-TPL-1001',
        registrationNumber: 'REG-TPL-1001',
        studentName: 'طالب قالب',
        email: 'student-tpl@example.test',
        fatherName: 'أحمد قالب',
        fatherPhone: '01000000011',
        fatherQualification: 'دكتوراه',
        motherName: 'منى قالب',
        motherPhone: '01000000012',
        motherQualification: 'ماجستير',
        guardianName: 'ولي الأمر قالب',
        guardianPhone: '01000000013',
        guardianRelationship: 'ولي الأمر',
        guardianQualification: 'ليسانس',
        guardianEmail: 'guardian-tpl@example.test',
      }),
    ]);
    const preview = await previewStudentImport(allContext, {
      file,
      branchId: branchAId,
      academicYearId: yearId,
    });
    expect(preview.rows[0]?.status).toBe('VALID');

    const result = await confirmStudentImport(allContext, {
      batchId: preview.batch.id,
      duplicateStrategy: 'SKIP',
    });
    expect(result.rows[0]?.status).toBe('IMPORTED');

    const student = await prisma.student.findFirstOrThrow({
      where: { organizationId, nationalId: '30101011234592' },
      include: {
        personProfile: {
          include: {
            studentLinks: { include: { guardian: { include: { guardianRecord: true } } } },
          },
        },
        enrollments: true,
      },
    });
    expect(student.enrollments[0]?.sectionId).toBe(sectionId);
    expect(student.enrollments[0]?.gradeId).toBe(gradeId);
    expect(student.enrollments[0]?.foreignLanguage).toBe('الإنجليزية');
    expect(student.enrollments[0]?.secondLanguage).toBe('الفرنسية');
    const qualification = (relationship: string) =>
      student.personProfile.studentLinks.find((link) => link.relationship === relationship)
        ?.guardian.guardianRecord?.qualification;
    expect(qualification('FATHER')).toBe('دكتوراه');
    expect(qualification('MOTHER')).toBe('ماجستير');
    expect(qualification('ولي الأمر')).toBe('ليسانس');
  });

  it('accepts repeated plain qualification headers', async () => {
    const { previewStudentImport, confirmStudentImport } = await import('@/lib/admissions/import');
    const headers = ALL_REGISTRATION_FIELD_BY_ORDER.map((field) =>
      ['fatherQualification', 'motherQualification', 'guardianQualification'].includes(field.key)
        ? 'المؤهل'
        : field.labelAr,
    );
    const file = await workbookFileWithHeaders(headers, [
      validRow({
        schoolStudentCode: 'SCH-PLAIN-1001',
        nationalId: '30101011234593',
        studentCode: 'STD-PLAIN-1001',
        registrationNumber: 'REG-PLAIN-1001',
        studentName: 'طالب مؤهل',
        email: 'student-plain@example.test',
        fatherName: 'أحمد مؤهل',
        fatherPhone: '01000000021',
        fatherQualification: 'دبلوم',
        motherName: 'منى مؤهل',
        motherPhone: '01000000022',
        motherQualification: 'بكالوريوس',
        guardianName: 'ولي مؤهل',
        guardianPhone: '01000000023',
        guardianRelationship: 'ولي الأمر',
        guardianQualification: 'ماجستير',
        guardianEmail: 'guardian-plain@example.test',
      }),
    ]);
    const preview = await previewStudentImport(allContext, {
      file,
      branchId: branchAId,
      academicYearId: yearId,
    });
    expect(preview.rows[0]?.status).toBe('VALID');

    const result = await confirmStudentImport(allContext, {
      batchId: preview.batch.id,
      duplicateStrategy: 'SKIP',
    });
    expect(result.rows[0]?.status).toBe('IMPORTED');

    const student = await prisma.student.findFirstOrThrow({
      where: { organizationId, nationalId: '30101011234593' },
      include: {
        personProfile: {
          include: {
            studentLinks: { include: { guardian: { include: { guardianRecord: true } } } },
          },
        },
      },
    });
    const qualification = (relationship: string) =>
      student.personProfile.studentLinks.find((link) => link.relationship === relationship)
        ?.guardian.guardianRecord?.qualification;
    expect(qualification('FATHER')).toBe('دبلوم');
    expect(qualification('MOTHER')).toBe('بكالوريوس');
    expect(qualification('ولي الأمر')).toBe('ماجستير');
  });

  it('force-imports invalid rows as inactive incomplete student profiles', async () => {
    const { previewStudentImport, confirmStudentImport } = await import('@/lib/admissions/import');
    const file = await workbookFile([
      validRow({
        nationalId: '30101011234580',
        schoolStudentCode: 'SCH-IMP-3001',
        studentCode: 'STD-IMP-3001',
        registrationNumber: 'REG-IMP-3001',
        studentName: 'طالب استيراد قسري صالح',
      }),
      validRow({
        studentName: 'طالب ناقص البيانات',
        nationalId: '',
        schoolStudentCode: '',
        studentCode: '',
        registrationNumber: '',
        sectionId: '',
        gradeId: '',
        nonEgyptianBirthDate: '',
      }),
    ]);
    const preview = await previewStudentImport(allContext, {
      file,
      branchId: branchAId,
      academicYearId: yearId,
    });
    expect(preview.batch.validRows).toBe(1);
    expect(preview.batch.invalidRows).toBe(1);

    const result = await confirmStudentImport(allContext, {
      batchId: preview.batch.id,
      duplicateStrategy: 'SKIP',
      forceImport: true,
    });
    expect(result.batch.status).toBe('PARTIAL');
    expect(result.batch.importedRows).toBe(2);
    expect(result.batch.forcedRows).toBe(1);
    expect(result.batch.failedRows).toBe(0);

    const forcedRow = result.rows.find((row) => row.rowNumber === 3);
    expect(forcedRow?.status).toBe('IMPORTED_WITH_ERRORS');
    expect(forcedRow?.studentId).toBeTruthy();

    const forcedStudent = await prisma.student.findUniqueOrThrow({
      where: { id: forcedRow?.studentId ?? '' },
      include: {
        personProfile: {
          include: {
            studentLinks: { include: { guardian: { include: { guardianRecord: true } } } },
          },
        },
        enrollments: true,
        administrativeNotes: true,
        statusHistory: true,
      },
    });
    expect(forcedStudent.status).toBe('INACTIVE');
    expect(forcedStudent.enrollments).toHaveLength(0);
    expect(forcedStudent.phone).toBe('01000000009');
    expect(forcedStudent.email).toBe('student1001@example.test');
    expect(forcedStudent.address).toBe('القاهرة - مدينة نصر');
    expect(forcedStudent.previousSchool).toBe('مدرسة النور');
    expect(forcedStudent.personProfile.nameEn).toBe('طالب ناقص البيانات');
    expect(forcedStudent.personProfile.nameAr).toBe('طالب ناقص البيانات');
    expect(forcedStudent.personProfile.studentLinks).toHaveLength(2);
    const forcedFather = forcedStudent.personProfile.studentLinks.find(
      (link) => link.relationship === 'الأب',
    );
    expect(forcedFather?.guardian.guardianRecord?.qualification).toBe('بكالوريوس');
    const forcedMother = forcedStudent.personProfile.studentLinks.find(
      (link) => link.relationship === 'MOTHER',
    );
    expect(forcedMother?.guardian.guardianRecord?.occupation).toBe('طبيبة');
    expect(forcedStudent.administrativeNotes).toHaveLength(1);
    expect(forcedStudent.administrativeNotes[0]?.content).toContain('"gender"');
    expect(forcedStudent.statusHistory[0]?.reason).toContain('Force-imported');
    expect(
      await prisma.auditLog.count({
        where: {
          organizationId,
          action: 'student.import.forced',
          entityId: forcedStudent.id,
        },
      }),
    ).toBe(1);
  });

  it('force-imports a batch that has no valid rows', async () => {
    const { previewStudentImport, confirmStudentImport } = await import('@/lib/admissions/import');
    const file = await workbookFile([
      validRow({
        studentName: 'طالب بلا بيانات أخرى',
        nationalId: '',
        schoolStudentCode: '',
        studentCode: '',
        registrationNumber: '',
        sectionId: '',
        gradeId: '',
        nonEgyptianBirthDate: '',
      }),
    ]);
    const preview = await previewStudentImport(allContext, {
      file,
      branchId: branchAId,
      academicYearId: yearId,
    });
    expect(preview.batch.validRows).toBe(0);
    expect(preview.batch.invalidRows).toBe(1);

    const result = await confirmStudentImport(allContext, {
      batchId: preview.batch.id,
      duplicateStrategy: 'SKIP',
      forceImport: true,
    });
    expect(result.batch.status).toBe('PARTIAL');
    expect(result.batch.importedRows).toBe(1);
    expect(result.batch.forcedRows).toBe(1);
    expect(result.batch.failedRows).toBe(0);
    expect(result.rows[0]?.status).toBe('IMPORTED_WITH_ERRORS');
  });

  it('force-imports all available data and enrolls when section data is valid', async () => {
    const { previewStudentImport, confirmStudentImport } = await import('@/lib/admissions/import');
    const file = await workbookFile([
      validRow({
        studentName: 'طالب قسري كامل البيانات',
        nationalId: '',
        nonEgyptianBirthDate: '',
        gender: '',
        guardianPhone: '',
        schoolStudentCode: 'SCH-IMP-4001',
        studentCode: 'STD-IMP-4001',
        registrationNumber: 'REG-IMP-4001',
        enrollmentType: 'TRANSFER',
      }),
    ]);
    const preview = await previewStudentImport(allContext, {
      file,
      branchId: branchAId,
      academicYearId: yearId,
    });
    expect(preview.batch.validRows).toBe(0);
    expect(preview.batch.invalidRows).toBe(1);

    const result = await confirmStudentImport(allContext, {
      batchId: preview.batch.id,
      duplicateStrategy: 'SKIP',
      forceImport: true,
    });
    expect(result.batch.status).toBe('PARTIAL');
    expect(result.batch.importedRows).toBe(1);
    expect(result.batch.forcedRows).toBe(1);
    expect(result.rows[0]?.status).toBe('IMPORTED_WITH_ERRORS');

    const student = await prisma.student.findUniqueOrThrow({
      where: { id: result.rows[0]?.studentId ?? '' },
      include: {
        personProfile: {
          include: {
            studentLinks: { include: { guardian: { include: { guardianRecord: true } } } },
          },
        },
        enrollments: true,
      },
    });
    expect(student.status).toBe('ACTIVE');
    expect(student.phone).toBe('01000000009');
    expect(student.email).toBe('student1001@example.test');
    expect(student.address).toBe('القاهرة - مدينة نصر');
    expect(student.previousSchool).toBe('مدرسة النور');
    expect(student.personProfile.studentLinks).toHaveLength(2);
    const primary = student.personProfile.studentLinks.find((link) => link.isPrimary);
    expect(primary?.relationship).toBe('الأب');
    expect(primary?.guardian.guardianRecord?.email).toBe('guardian1001@example.test');
    expect(student.enrollments).toHaveLength(1);
    expect(student.enrollments[0]?.sectionId).toBe(sectionId);
    expect(student.enrollments[0]?.enrollmentType).toBe('TRANSFER');
    expect(student.enrollments[0]?.enrollmentRegistrationType).toBe('جديد');
    expect(student.enrollments[0]?.enrollmentNote).toBe('ملاحظة استيراد');
    expect(student.enrollments[0]?.foreignLanguage).toBe('الإنجليزية');
    expect(student.enrollments[0]?.secondLanguage).toBe('الفرنسية');
    expect(student.enrollments[0]?.specialization).toBeNull();
  });

  it('force-imports duplicate rows by updating the existing student', async () => {
    const { previewStudentImport, confirmStudentImport } = await import('@/lib/admissions/import');
    const nationalId = '30101011234590';
    const firstFile = await workbookFile([
      validRow({
        studentName: 'طالب تحديث قسري',
        nationalId,
        schoolStudentCode: '',
        studentCode: '',
        registrationNumber: '',
        sectionId: '',
        gradeId: '',
        nonEgyptianBirthDate: '',
      }),
    ]);
    const firstPreview = await previewStudentImport(allContext, {
      file: firstFile,
      branchId: branchAId,
      academicYearId: yearId,
    });
    const firstResult = await confirmStudentImport(allContext, {
      batchId: firstPreview.batch.id,
      duplicateStrategy: 'SKIP',
      forceImport: true,
    });
    const firstStudent = await prisma.student.findFirstOrThrow({
      where: { organizationId, nationalId },
      include: { enrollments: true },
    });
    expect(firstStudent.schoolStudentCode).toBeNull();
    expect(firstStudent.studentCode).toBeNull();
    expect(firstStudent.registrationNumber).toBeNull();
    expect(firstStudent.enrollments).toHaveLength(0);
    expect(firstResult.rows[0]?.status).toBe('IMPORTED_WITH_ERRORS');

    const secondFile = await workbookFile([
      validRow({
        studentName: 'طالب تحديث قسري',
        nationalId,
        schoolStudentCode: 'SCH-UPD-5001',
        studentCode: 'STD-UPD-5001',
        registrationNumber: 'REG-UPD-5001',
      }),
    ]);
    const secondPreview = await previewStudentImport(allContext, {
      file: secondFile,
      branchId: branchAId,
      academicYearId: yearId,
    });
    expect(secondPreview.rows[0]?.status).toBe('DUPLICATE');

    const secondResult = await confirmStudentImport(allContext, {
      batchId: secondPreview.batch.id,
      duplicateStrategy: 'SKIP',
      forceImport: true,
    });
    expect(secondResult.batch.importedRows).toBe(1);
    expect(secondResult.batch.forcedRows).toBe(1);
    expect(secondResult.batch.skippedRows).toBe(0);
    expect(secondResult.rows[0]?.status).toBe('IMPORTED');

    const updated = await prisma.student.findFirstOrThrow({
      where: { organizationId, nationalId },
      include: { enrollments: true },
    });
    expect(updated.id).toBe(firstStudent.id);
    expect(updated.schoolStudentCode).toBe('SCH-UPD-5001');
    expect(updated.studentCode).toBe('STD-UPD-5001');
    expect(updated.registrationNumber).toBe('REG-UPD-5001');
    expect(updated.status).toBe('ACTIVE');
    expect(updated.enrollments).toHaveLength(1);
    expect(updated.enrollments[0]?.sectionId).toBe(sectionId);
    expect(updated.enrollments[0]?.gradeId).toBe(gradeId);
    expect(
      await prisma.student.count({
        where: { organizationId, nationalId },
      }),
    ).toBe(1);
  });

  it('does not force-import rows without a student name', async () => {
    const { previewStudentImport, confirmStudentImport } = await import('@/lib/admissions/import');
    const file = await workbookFile([
      validRow({
        studentName: '',
        nationalId: '',
        schoolStudentCode: '',
        studentCode: '',
        registrationNumber: '',
        sectionId: '',
        gradeId: '',
        nonEgyptianBirthDate: '',
      }),
    ]);
    const preview = await previewStudentImport(allContext, {
      file,
      branchId: branchAId,
      academicYearId: yearId,
    });
    const result = await confirmStudentImport(allContext, {
      batchId: preview.batch.id,
      duplicateStrategy: 'SKIP',
      forceImport: true,
    });
    expect(result.batch.status).toBe('FAILED');
    expect(result.batch.importedRows).toBe(0);
    expect(result.batch.forcedRows).toBe(0);
    expect(result.batch.failedRows).toBe(1);
    expect(result.rows[0]?.status).toBe('FAILED');
    expect(result.rows[0]?.errors).toContainEqual(
      expect.objectContaining({ code: 'FORCE_IMPORT_NAME_REQUIRED' }),
    );
  });

  it('rejects force import without the dedicated permission', async () => {
    const { previewStudentImport, confirmStudentImport } = await import('@/lib/admissions/import');
    const file = await workbookFile([
      validRow({
        studentName: '',
        nationalId: '',
        schoolStudentCode: '',
        studentCode: '',
        registrationNumber: '',
        sectionId: '',
        gradeId: '',
        nonEgyptianBirthDate: '',
      }),
    ]);
    const preview = await previewStudentImport(noForceContext, {
      file,
      branchId: branchAId,
      academicYearId: yearId,
    });
    await expect(
      confirmStudentImport(noForceContext, {
        batchId: preview.batch.id,
        forceImport: true,
      }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('updates every registration group without losing history', async () => {
    const people = await import('@/lib/admissions/people');
    const student = await prisma.student.findFirstOrThrow({
      where: { organizationId, nationalId: '30101011234567' },
    });
    const updated = await people.updateStudent(allContext, student.id, {
      nameAr: 'اسم محدث',
      nameEn: 'Updated Student',
      registrationType: 'تحويل',
      chronicDiseases: 'ربو',
      fatherNameAr: 'أحمد المحدث',
      fatherNameEn: 'Ahmed Updated',
      fatherQualification: 'ماجستير',
      fatherPhone: '01000000001',
      guardianNameAr: 'أحمد المحدث',
      guardianNameEn: 'Ahmed Updated',
      guardianPhone: '01000000001',
      guardianRelationship: 'الأب',
      enrollmentRegistrationType: 'مستجد',
      enrollmentNote: 'ملاحظة محدثة',
      foreignLanguage: 'الإنجليزية',
      secondLanguage: 'الألمانية',
      exemptions: 'إعفاء',
      specialization: 'رياضيات',
    });
    expect(updated.nameAr).toBe('اسم محدث');
    expect(updated.registrationType).toBe('تحويل');
    expect(updated.chronicDiseases).toBe('ربو');
    expect(updated.currentEnrollment?.enrollmentRegistrationType).toBe('مستجد');
    expect(updated.currentEnrollment?.secondLanguage).toBe('الألمانية');
    expect(updated.currentEnrollment?.exemptions).toBe('إعفاء');
    expect(updated.currentEnrollment?.specialization).toBe('رياضيات');
    const father = updated.guardians.find((guardian) => guardian.relationship === 'الأب');
    expect(father?.nameEn).toBe('Ahmed Updated');
    expect(father?.qualification).toBe('ماجستير');
    const history = await prisma.studentStatusHistory.count({ where: { studentId: student.id } });
    expect(history).toBeGreaterThan(0);
  });

  it('serializes concurrent duplicate creation and duplicate import confirmation', async () => {
    const { registerStudent } = await import('@/lib/admissions/registration');
    const input = {
      sectionId,
      gradeId,
      enrollmentDate: new Date('2026-09-01T00:00:00.000Z'),
      enrollmentType: 'NEW' as const,
      nameAr: 'طالب تزامن',
      nameEn: 'Concurrent Student',
      dateOfBirth: new Date('2001-01-01T00:00:00.000Z'),
      gender: 'MALE' as const,
      guardianNameEn: 'Concurrent Guardian',
      guardianNameAr: 'ولي أمر التزامن',
      guardianPhone: '01000000019',
      guardianRelationship: 'LEGAL_GUARDIAN',
      nationalId: '30101011234570',
    };
    const registrationResults = await Promise.allSettled([
      registerStudent(allContext, input),
      registerStudent(allContext, input),
    ]);
    expect(registrationResults.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    const registrationFailure = registrationResults.find((result) => result.status === 'rejected');
    expect(registrationFailure?.status).toBe('rejected');
    if (registrationFailure?.status === 'rejected') {
      expect(registrationFailure.reason).toMatchObject({ status: 409 });
    }

    const { previewStudentImport, confirmStudentImport } = await import('@/lib/admissions/import');
    const file = await workbookFile([
      validRow({
        nationalId: '30101011234571',
        schoolStudentCode: 'SCH-IMP-2001',
        studentCode: 'STD-IMP-2001',
        registrationNumber: 'REG-IMP-2001',
        studentName: 'طالب تأكيد متزامن',
      }),
    ]);
    const preview = await previewStudentImport(allContext, {
      file,
      branchId: branchAId,
      academicYearId: yearId,
    });
    const confirmationResults = await Promise.allSettled([
      confirmStudentImport(allContext, { batchId: preview.batch.id }),
      confirmStudentImport(allContext, { batchId: preview.batch.id }),
    ]);
    expect(confirmationResults.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    const confirmationFailure = confirmationResults.find((result) => result.status === 'rejected');
    expect(confirmationFailure?.status).toBe('rejected');
    if (confirmationFailure?.status === 'rejected') {
      expect(confirmationFailure.reason).toMatchObject({ status: 409 });
    }
    expect(
      await prisma.student.count({
        where: { organizationId, nationalId: '30101011234571' },
      }),
    ).toBe(1);
  });

  it('rejects cross-branch imports and unauthorized templates', async () => {
    const { previewStudentImport } = await import('@/lib/admissions/import');
    const file = await workbookFile([validRow({ nationalId: '30101011234568' })]);
    await expect(
      previewStudentImport(branchAContext, {
        file,
        branchId: branchBId,
        academicYearId: yearId,
      }),
    ).rejects.toMatchObject({ status: 403 });

    const { buildStudentRegistrationTemplate } = await import('@/lib/admissions/import-template');
    const limitedPermissions = await prisma.permission.findMany({
      where: { code: { in: ['student.profile.view'] } },
      select: { code: true },
    });
    const limitedRole = await createRole(
      prisma,
      organizationId,
      'registration-import-viewer',
      limitedPermissions.map((permission) => permission.code),
    );
    await createTestUser(prisma, {
      organizationId,
      branchId: branchAId,
      email: 'registration-import-viewer@example.test',
      roleId: limitedRole.id,
      allBranches: false,
    });
    const viewerContext = await contextFor('registration-import-viewer@example.test');
    await expect(
      buildStudentRegistrationTemplate(viewerContext, {
        branchId: branchAId,
        academicYearId: yearId,
      }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('prevents duplicate identifiers and rejects duplicate workbook headers', async () => {
    const { registerStudent } = await import('@/lib/admissions/registration');
    await expect(
      registerStudent(allContext, {
        sectionId,
        gradeId,
        enrollmentDate: new Date('2026-09-01T00:00:00.000Z'),
        enrollmentType: 'NEW',
        nameAr: 'طالب مكرر',
        nameEn: 'Duplicate Student',
        dateOfBirth: new Date('2001-01-01T00:00:00.000Z'),
        gender: 'MALE',
        guardianNameEn: 'Guardian Duplicate',
        guardianNameAr: 'ولي أمر مكرر',
        guardianPhone: '01000000009',
        guardianRelationship: 'LEGAL_GUARDIAN',
        nationalId: '30101011234567',
      }),
    ).rejects.toMatchObject({ status: 409, code: 'duplicate_student' });

    const { previewStudentImport } = await import('@/lib/admissions/import');
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Students');
    const headers = ALL_REGISTRATION_FIELD_BY_ORDER.map((field) => field.labelAr);
    worksheet.addRow([...headers, 'نوع القيد']);
    worksheet.addRow([
      ...ALL_REGISTRATION_FIELD_BY_ORDER.map((field) => validRow()[field.key] ?? ''),
      'جديد',
    ]);
    const buffer = await workbook.xlsx.writeBuffer();
    const file = new File([buffer as ArrayBuffer], 'duplicate-header.xlsx');
    await expect(
      previewStudentImport(allContext, { file, branchId: branchAId, academicYearId: yearId }),
    ).rejects.toMatchObject({ status: 400, code: 'ambiguous_import_headers' });
  });
});
