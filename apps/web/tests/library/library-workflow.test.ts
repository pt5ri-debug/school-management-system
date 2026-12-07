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
let branchId: string;
let studentId: string;
let adminId: string;
let context: AuthContext;

async function contextFor(email: string): Promise<AuthContext> {
  const session = await loginUser(email);
  const { getSessionFromRequest } = await import('@/lib/security/session');
  const auth = await getSessionFromRequest(
    new Request(`${TEST_ORIGIN}/admin`, {
      headers: authHeaders(session.session.token, session.session.csrfToken),
    }),
  );
  if (!auth) throw new Error('Session context was not created');
  return auth;
}

beforeAll(async () => {
  database = await createTestDatabase('library-workflow');
  prisma = database.prisma;
  const organization = await createOrganization(prisma, 'library-workflow', 'MAIN');
  organizationId = organization.organizationId;
  branchId = organization.branchId;
  await ensureSecurityPermissions(prisma);
  const allPermissions = await prisma.permission.findMany({ select: { code: true } });
  const adminRole = await createRole(
    prisma,
    organizationId,
    'administrator',
    allPermissions.map((permission) => permission.code),
  );
  const admin = await createTestUser(prisma, {
    organizationId,
    branchId,
    email: 'library-admin@example.test',
    roleId: adminRole.id,
    allBranches: true,
  });
  adminId = admin.id;
  context = await contextFor('library-admin@example.test');

  await prisma.academicYear.create({
    data: {
      organizationId,
      name: '2026-2027',
      startsOn: new Date('2026-08-20T00:00:00.000Z'),
      endsOn: new Date('2027-06-20T00:00:00.000Z'),
      isActive: true,
    },
  });

  const profile = await prisma.personProfile.create({
    data: {
      organizationId,
      branchId,
      profileType: 'STUDENT',
      referenceCode: 'STUDENT-LIB-1',
      nameEn: 'Library Student',
      nameAr: 'طالب المكتبة',
    },
  });
  const student = await prisma.student.create({
    data: {
      organizationId,
      branchId,
      personProfileId: profile.id,
      studentNumber: 'LIB-001',
      dateOfBirth: new Date('2016-04-12T00:00:00.000Z'),
      gender: 'MALE',
      createdBy: adminId,
    },
  });
  studentId = student.id;
});

afterAll(async () => {
  await database.close();
});

describe('library workflow', () => {
  it('configures a library, circulates a copy, and records an incident charge', async () => {
    const { saveLibrarySettings, getLibrarySettings } = await import('@/lib/library/settings');
    const { createBookTitle } = await import('@/lib/library/catalog');
    const { createCopy } = await import('@/lib/library/copies');
    const { registerBorrower } = await import('@/lib/library/borrowers');
    const { checkoutBook, returnBook } = await import('@/lib/library/circulation');
    const { reportIncident, actOnCharge } = await import('@/lib/library/incidents');
    const { listLoans } = await import('@/lib/library/circulation');

    const library = await saveLibrarySettings(context, {
      branchId,
      code: 'MAIN',
      nameEn: 'Main library',
      nameAr: 'المكتبة الرئيسية',
      locationEn: null,
      locationAr: null,
      maxBorrowingLimit: 5,
      defaultLoanDays: 14,
      maxRenewals: 2,
      renewalDays: 7,
      allowReservations: true,
      reservationHoldDays: 3,
      maxActiveReservations: 3,
      allowStudents: true,
      allowStaff: true,
      allowOther: false,
      requireActiveEnrollment: false,
      blockOnOverdue: true,
      blockOnLost: true,
      blockOnOpenIncident: true,
      overdueGraceDays: 0,
      overdueFinePerDayMinor: 100,
      lostChargeMinor: 5000,
      damagedChargeMinor: 2000,
      replacementChargeMinor: 5000,
      autoChargeOverdue: false,
      autoChargeLost: true,
      autoChargeDamaged: false,
      requireChargeApproval: true,
      chargeCurrencyCode: 'USD',
      notes: null,
    });
    expect(library.id).toBeTruthy();
    expect((await getLibrarySettings(context, branchId))?.code).toBe('MAIN');

    const title = await createBookTitle(context, {
      isbn: '9781234567890',
      titleEn: 'Test book',
      titleAr: 'كتاب تجريبي',
      authorsText: 'Test Author',
      publishersText: 'Test Publisher',
      categoriesText: 'FICTION',
      keywordsText: 'test, library',
      languageCode: 'en',
      publicationYear: 2020,
      edition: '1',
      descriptionEn: 'A test book',
      descriptionAr: 'كتاب تجريبي',
    });
    expect(title.id).toBeTruthy();

    const copy = await createCopy(context, {
      branchId,
      libraryId: library.id,
      titleId: title.id,
      copyNumber: 'C-001',
      barcode: 'LIB-BARCODE-001',
      condition: 'GOOD',
      status: 'AVAILABLE',
    });
    expect(copy.status).toBe('AVAILABLE');

    const borrower = await registerBorrower(context, {
      branchId,
      libraryId: library.id,
      borrowerType: 'STUDENT',
      studentId,
    });
    expect(borrower.status).toBe('ACTIVE');

    const loan = await checkoutBook(context, {
      branchId,
      libraryId: library.id,
      borrowerId: borrower.id,
      copyId: copy.id,
      dueAt: new Date(Date.now() + 14 * 86_400_000),
    });
    expect(loan.status).toBe('ACTIVE');
    expect((await listLoans(context, { branchId, status: 'ACTIVE' })).items).toHaveLength(1);

    const returned = await returnBook(context, {
      loanId: loan.id,
      condition: 'GOOD',
      notes: 'Returned in good condition',
    });
    expect(returned.loanId).toBe(loan.id);
    expect((await prisma.libraryLoan.findUniqueOrThrow({ where: { id: loan.id } })).status).toBe(
      'RETURNED',
    );
    expect((await prisma.bookCopy.findUniqueOrThrow({ where: { id: copy.id } })).status).toBe(
      'AVAILABLE',
    );

    const incidentResult = await reportIncident(context, {
      branchId,
      libraryId: library.id,
      copyId: copy.id,
      borrowerId: borrower.id,
      type: 'LOST',
      description: 'Copy was reported lost after return',
      createCharge: true,
      chargeAmountMinor: 5000,
      currencyCode: 'USD',
    });
    expect(incidentResult.chargeId).toBeTruthy();

    const charge = await prisma.libraryCharge.findUniqueOrThrow({
      where: { id: incidentResult.chargeId! },
    });
    expect(charge.status).toBe('PENDING_APPROVAL');
    expect(charge.amountMinor).toBe(5000);

    const approved = await actOnCharge(context, charge.id, 'APPROVE', 'Approved by test');
    expect(['APPROVED', 'INVOICED']).toContain(approved.status);
  });
});
