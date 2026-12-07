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
let academicYearId: string;
let studentId: string;
let adminId: string;
let driverUserId: string;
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
  database = await createTestDatabase('transportation-workflow');
  prisma = database.prisma;
  const organization = await createOrganization(prisma, 'transportation-workflow', 'MAIN');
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
    email: 'transport-admin@example.test',
    roleId: adminRole.id,
    allBranches: true,
  });
  adminId = admin.id;
  context = await contextFor('transport-admin@example.test');
  const driver = await createTestUser(prisma, {
    organizationId,
    branchId,
    email: 'transport-driver@example.test',
    roleId: adminRole.id,
  });
  driverUserId = driver.id;
  const year = await prisma.academicYear.create({
    data: {
      organizationId,
      name: '2026-2027',
      startsOn: new Date('2026-08-20T00:00:00.000Z'),
      endsOn: new Date('2027-06-20T00:00:00.000Z'),
      isActive: true,
    },
  });
  academicYearId = year.id;
  const profile = await prisma.personProfile.create({
    data: {
      organizationId,
      branchId,
      profileType: 'STUDENT',
      referenceCode: 'STUDENT-TRANS-1',
      nameEn: 'Transport Student',
      nameAr: 'طالب النقل',
    },
  });
  const student = await prisma.student.create({
    data: {
      organizationId,
      branchId,
      personProfileId: profile.id,
      studentNumber: 'TRANS-001',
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

describe('transportation workflow', () => {
  it('configures transportation, allocates a student, and reconciles a trip', async () => {
    const { saveTransportationSettings } = await import('@/lib/transportation/settings');
    const { createVehicle } = await import('@/lib/transportation/fleet');
    const { createTransportationStaff } = await import('@/lib/transportation/staff');
    const { createRoute, replaceRouteStops } = await import('@/lib/transportation/routes');
    const { createSubscription, actOnSubscription } = await import('@/lib/transportation/subscriptions');
    const { createTrip, actOnTrip, recordMovement, getTripReconciliation } = await import(
      '@/lib/transportation/trips'
    );

    await saveTransportationSettings(context, {
      branchId,
      academicYearId,
      isEnabled: true,
      serviceDays: '0,1,2,3,4,5,6',
      morningEnabled: true,
      afternoonEnabled: true,
      morningStart: '06:30',
      morningEnd: '08:00',
      afternoonStart: '13:30',
      afternoonEnd: '15:00',
      maxPassengersPerVehicle: 30,
      allowStudentSubscriptions: true,
      requireActiveEnrollment: false,
      requireApproval: true,
      allowRouteChanges: true,
      allowAuthorizedExceptions: true,
      cancellationNoticeDays: 1,
      suspensionMaxDays: 30,
      requireTripReconciliation: true,
      chargeCurrencyCode: 'USD',
      notes: null,
    });

    const vehicle = await createVehicle(context, {
      branchId,
      vehicleNumber: 'BUS-01',
      registrationPlate: 'ABC-123',
      vehicleType: 'Bus',
      manufacturer: 'Test',
      model: 'School',
      modelYear: 2024,
      passengerCapacity: 30,
      status: 'ACTIVE',
      registrationExpiry: new Date('2027-01-01T00:00:00.000Z'),
      insuranceExpiry: new Date('2027-01-01T00:00:00.000Z'),
      inspectionExpiry: new Date('2027-01-01T00:00:00.000Z'),
      maintenanceNotes: null,
      notes: null,
    });
    expect(vehicle.status).toBe('ACTIVE');

    const driver = await createTransportationStaff(context, {
      branchId,
      userId: driverUserId,
      staffType: 'DRIVER',
      employeeReference: 'EMP-1',
      licenseNumber: 'LIC-123',
      licenseClass: 'D',
      licenseExpiry: new Date('2028-01-01T00:00:00.000Z'),
      contactPhone: null,
      status: 'ACTIVE',
      notes: null,
    });

    const route = await createRoute(context, {
      branchId,
      academicYearId,
      code: 'R-01',
      nameEn: 'Morning route',
      nameAr: 'مسار الصباح',
      direction: 'BOTH',
      operatingDays: '0,1,2,3,4,5,6',
      status: 'ACTIVE',
      defaultVehicleId: vehicle.id,
      defaultDriverId: driver.id,
      defaultSupervisorId: null,
      notes: null,
    });
    const stops = await replaceRouteStops(context, {
      routeId: route.id,
      stops: [
        {
          sequence: 1,
          nameEn: 'Pickup',
          nameAr: 'الصعود',
          addressEn: null,
          addressAr: null,
          expectedTime: '06:30',
          latitude: null,
          longitude: null,
          isActive: true,
          notes: null,
        },
        {
          sequence: 2,
          nameEn: 'School',
          nameAr: 'المدرسة',
          addressEn: null,
          addressAr: null,
          expectedTime: '07:15',
          latitude: null,
          longitude: null,
          isActive: true,
          notes: null,
        },
      ],
    });
    expect(stops).toHaveLength(2);

    const subscription = await createSubscription(context, {
      branchId,
      studentId,
      academicYearId,
      routeId: route.id,
      pickupStopId: stops[0]!.id,
      dropoffStopId: stops[1]!.id,
      servicePeriod: 'BOTH',
      startDate: new Date('2026-09-01T00:00:00.000Z'),
      endDate: new Date('2026-12-31T00:00:00.000Z'),
      exceptionReason: null,
      notes: null,
    });
    expect(subscription.status).toBe('PENDING_APPROVAL');
    const approved = await actOnSubscription(context, subscription.id, {
      action: 'APPROVE',
      reason: 'Approved for testing',
    });
    expect(approved.status).toBe('ACTIVE');

    const trip = await createTrip(context, {
      routeId: route.id,
      serviceDate: new Date('2026-09-01T00:00:00.000Z'),
      servicePeriod: 'MORNING',
      vehicleId: vehicle.id,
      driverId: driver.id,
      supervisorId: null,
      notes: null,
    });
    expect(trip.status).toBe('PLANNED');
    const started = await actOnTrip(context, trip.id, { action: 'START', reason: 'Departure' });
    expect(started.status).toBe('IN_PROGRESS');
    const tripDetail = await prisma.transportationTrip.findUniqueOrThrow({
      where: { id: trip.id },
      include: { students: true },
    });
    const tripStudent = tripDetail.students[0]!;
    await recordMovement(context, trip.id, {
      tripStudentId: tripStudent.id,
      eventType: 'BOARDED',
      eventAt: new Date('2026-09-01T06:35:00.000Z'),
    });
    await recordMovement(context, trip.id, {
      tripStudentId: tripStudent.id,
      eventType: 'DROPPED_OFF',
      eventAt: new Date('2026-09-01T07:10:00.000Z'),
    });
    const reconciliation = await getTripReconciliation(context, trip.id);
    expect(reconciliation.unresolved).toHaveLength(0);
    const completed = await actOnTrip(context, trip.id, {
      action: 'COMPLETE',
      reason: 'Arrived',
    });
    expect(completed.status).toBe('COMPLETED');
  });

  it('records and resolves an incident, and prepares a transportation fee charge', async () => {
    const { reportIncident, updateIncident } = await import('@/lib/transportation/incidents');
    const { createFeeRule, createCharge, actOnCharge } = await import('@/lib/transportation/fees');
    const vehicle = await prisma.transportationVehicle.findFirstOrThrow({
      where: { organizationId, vehicleNumber: 'BUS-01' },
    });
    const subscription = await prisma.transportationSubscription.findFirstOrThrow({
      where: { organizationId, studentId },
    });
    const incident = await reportIncident(context, {
      branchId,
      tripId: null,
      studentId,
      subscriptionId: subscription.id,
      type: 'GUARDIAN_NOTIFICATION',
      severity: 'LOW',
      occurredAt: new Date('2026-09-01T07:00:00.000Z'),
      description: 'Guardian called about pickup time.',
      actionTaken: null,
      notes: null,
    });
    expect(incident.status).toBe('OPEN');
    const resolved = await updateIncident(context, incident.id, {
      action: 'RESOLVE',
      severity: 'LOW',
      description: 'Guardian called about pickup time.',
      actionTaken: 'Called guardian back.',
      status: 'RESOLVED',
      resolution: 'Guardian confirmed the updated pickup time.',
      reason: 'Resolved with guardian',
    });
    expect(resolved.status).toBe('RESOLVED');

    const rule = await createFeeRule(context, {
      branchId,
      academicYearId,
      routeId: subscription.routeId,
      servicePeriod: 'BOTH',
      billingCycle: 'MONTHLY',
      amountMinor: 15000,
      currencyCode: 'USD',
      descriptionEn: 'Monthly bus fee',
      descriptionAr: 'رسم النقل الشهري',
      isActive: true,
      effectiveFrom: new Date('2026-09-01T00:00:00.000Z'),
      effectiveTo: new Date('2026-12-31T00:00:00.000Z'),
    });
    expect(rule.amountMinor).toBe(15000);
    const charge = await createCharge(context, {
      subscriptionId: subscription.id,
      periodKey: '2026-09',
      billingCycle: 'MONTHLY',
    });
    expect(charge.status).toBe('PENDING_APPROVAL');
    expect(charge.amountMinor).toBe(15000);
    const invoiced = await actOnCharge(context, charge.id, { action: 'APPROVE' });
    expect(invoiced.status).toBe('INVOICED');
    expect(invoiced.invoiceId).toBeTruthy();
    const invoice = await prisma.invoice.findUniqueOrThrow({ where: { id: invoiced.invoiceId! } });
    expect(invoice.exchangeRateSnapshotId).toBeTruthy();
    expect(invoice.totalMinor).toBe(15000);
    expect(vehicle.id).toBeTruthy();
  });

  it('reports fleet and allocation data for the branch', async () => {
    const { getTransportationReport } = await import('@/lib/transportation/reports');
    const report = await getTransportationReport(context, {
      report: 'PASSENGER_ALLOCATION',
      branchId,
      from: '2026-09-01',
      page: 1,
      pageSize: 25,
    });
    expect(report.columns.length).toBeGreaterThan(0);
    expect(report.rows.length).toBeGreaterThan(0);
  });
});
