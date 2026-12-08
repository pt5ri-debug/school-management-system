// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PrismaClient } from '@/src/generated/prisma/client';
import type { AuthContext } from '@/lib/security/session';
import { FACILITIES_PERMISSIONS, MAINTENANCE_PERMISSIONS } from '@/lib/facilities/constants';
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
let adminContext: AuthContext;
let approverContext: AuthContext;
let secondApproverContext: AuthContext;
let branchBContext: AuthContext;
let employeeId: string;
let facilityAId: string;
let facilityTypeId: string;
let categoryId: string;
let priorityId: string;
let safetyPriorityId: string;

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
  database = await createTestDatabase('facilities-maintenance');
  prisma = database.prisma;
  const organization = await createOrganization(prisma, 'facilities-maintenance', 'MAIN');
  organizationId = organization.organizationId;
  branchAId = organization.branchId;
  const branchB = await prisma.branch.create({
    data: { organizationId, code: 'SECOND', nameEn: 'Second branch', nameAr: 'الفرع الثاني' },
  });
  branchBId = branchB.id;
  const allPermissions = await prisma.permission.findMany({ select: { code: true } });
  const adminRole = await createRole(
    prisma,
    organizationId,
    'administrator',
    allPermissions.map((permission) => permission.code),
  );
  const approverRole = await createRole(
    prisma,
    organizationId,
    'facilities-approver',
    allPermissions.map((permission) => permission.code),
  );
  const branchBRole = await createRole(prisma, organizationId, 'facilities-branch-b', [
    FACILITIES_PERMISSIONS.view,
  ]);
  const admin = await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: 'facilities-admin@example.test',
    roleId: adminRole.id,
    allBranches: true,
  });
  await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: 'facilities-approver@example.test',
    roleId: approverRole.id,
    allBranches: true,
  });
  await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: 'facilities-approver-2@example.test',
    roleId: approverRole.id,
    allBranches: true,
  });
  await createTestUser(prisma, {
    organizationId,
    branchId: branchBId,
    email: 'facilities-branch-b@example.test',
    roleId: branchBRole.id,
  });
  adminContext = await contextFor('facilities-admin@example.test');
  approverContext = await contextFor('facilities-approver@example.test');
  secondApproverContext = await contextFor('facilities-approver-2@example.test');
  branchBContext = await contextFor('facilities-branch-b@example.test');
  const status = await prisma.hrEmploymentStatus.create({
    data: {
      organizationId,
      code: 'ACTIVE',
      nameEn: 'Active',
      nameAr: 'نشط',
      category: 'ACTIVE',
      createdBy: admin.id,
    },
  });
  const department = await prisma.hrDepartment.create({
    data: {
      organizationId,
      branchId: branchAId,
      code: 'FAC',
      nameEn: 'Facilities',
      nameAr: 'المرافق',
      createdBy: admin.id,
    },
  });
  const employee = await prisma.hrEmployee.create({
    data: {
      organizationId,
      branchId: branchAId,
      employeeNumber: 'EMP-500',
      nameEn: 'Maintenance Technician',
      nameAr: 'فني صيانة',
      employmentStatusId: status.id,
      departmentId: department.id,
      hireDate: new Date('2025-01-01T00:00:00.000Z'),
      createdBy: admin.id,
    },
  });
  employeeId = employee.id;
  const { getFacilityOptions } = await import('@/lib/facilities/settings');
  const options = await getFacilityOptions(adminContext);
  facilityTypeId = options.types[0]!.id;
  categoryId = options.categories.find((category) => category.code === 'ELECTRICAL')!.id;
  priorityId = options.priorities.find((priority) => priority.code === 'MEDIUM')!.id;
  safetyPriorityId = options.priorities.find((priority) => priority.code === 'EMERGENCY')!.id;
  const { createFacility } = await import('@/lib/facilities/facilities');
  const facility = await createFacility(adminContext, {
    branchId: branchAId,
    code: 'BLDG-A',
    nameEn: 'Main building',
    nameAr: 'المبنى الرئيسي',
    facilityTypeId,
    building: 'A',
    floor: '1',
    roomNumber: '101',
    capacity: 30,
    departmentId: department.id,
    responsibleEmployeeId: employeeId,
  });
  facilityAId = facility.id;
});

afterAll(async () => {
  await database.close();
});

describe('facilities and maintenance', () => {
  it('creates facilities, components, and prevents duplicate facility codes', async () => {
    const { createFacility, createFacilityComponent } = await import('@/lib/facilities/facilities');
    const component = await createFacilityComponent(adminContext, {
      facilityId: facilityAId,
      code: 'AC-01',
      nameEn: 'Air conditioner',
      nameAr: 'مكيف',
      componentType: 'AIR_CONDITIONING',
      manufacturer: 'Example',
      serialNumber: 'SN-001',
    });
    expect(component.facilityId).toBe(facilityAId);
    await expect(
      createFacility(adminContext, {
        branchId: branchAId,
        code: 'BLDG-A',
        nameEn: 'Duplicate',
        nameAr: 'مكرر',
        facilityTypeId,
      }),
    ).rejects.toThrow();
  });

  it('enforces branch isolation for facility readers', async () => {
    const { getFacility, listFacilities } = await import('@/lib/facilities/facilities');
    await expect(getFacility(branchBContext, facilityAId)).rejects.toMatchObject({ status: 403 });
    const list = await listFacilities(branchBContext);
    expect(list.total).toBe(0);
  });

  it('records and clears safety restrictions and blocks availability bypass', async () => {
    const {
      clearFacilityRestriction,
      getFacility,
      recordFacilityRestriction,
      updateFacilityAvailability,
    } = await import('@/lib/facilities/facilities');
    const restriction = await recordFacilityRestriction(adminContext, {
      facilityId: facilityAId,
      restrictionType: 'UNSAFE',
      reason: 'Exposed electrical wiring',
    });
    expect((await getFacility(adminContext, facilityAId)).status).toBe('RESTRICTED');
    await expect(
      updateFacilityAvailability(adminContext, facilityAId, 'AVAILABLE', 'Manual override'),
    ).rejects.toMatchObject({ status: 409 });
    await clearFacilityRestriction(adminContext, restriction.id, 'Repair verified by electrician');
    expect((await getFacility(adminContext, facilityAId)).status).toBe('AVAILABLE');
  });

  it('runs the request, work-order, cost, verification, and close lifecycle', async () => {
    const { createMaintenanceRequest, transitionMaintenanceRequest } =
      await import('@/lib/facilities/requests');
    const { createWorkOrderFromRequest, recordMaintenanceCost, transitionWorkOrder } =
      await import('@/lib/facilities/work-orders');
    const request = await createMaintenanceRequest(adminContext, {
      branchId: branchAId,
      facilityId: facilityAId,
      requestedByEmployeeId: employeeId,
      categoryId,
      description: 'Lighting circuit is intermittent',
      priorityId,
      submit: true,
    });
    await expect(
      transitionMaintenanceRequest(adminContext, request.id, { action: 'APPROVE' }),
    ).rejects.toMatchObject({ status: 403 });
    const approved = await transitionMaintenanceRequest(approverContext, request.id, {
      action: 'APPROVE',
    });
    expect(approved.status).toBe('APPROVED');
    const workOrder = await createWorkOrderFromRequest(adminContext, request.id, { approve: true });
    expect(workOrder.requestId).toBe(request.id);
    await transitionWorkOrder(adminContext, workOrder.id, {
      action: 'ASSIGN',
      assignedEmployeeId: employeeId,
    });
    await transitionWorkOrder(adminContext, workOrder.id, { action: 'START' });
    await transitionWorkOrder(adminContext, workOrder.id, {
      action: 'COMPLETE',
      completionNotes: 'Replaced faulty breaker',
    });
    await recordMaintenanceCost(adminContext, workOrder.id, {
      costType: 'PARTS',
      status: 'INCURRED',
      amountMinor: 2500,
      currencyCode: 'USD',
      notes: 'Breaker replacement',
    });
    const verified = await transitionWorkOrder(adminContext, workOrder.id, { action: 'VERIFY' });
    expect(verified.status).toBe('VERIFIED');
    const closed = await transitionWorkOrder(adminContext, workOrder.id, { action: 'CLOSE' });
    expect(closed.status).toBe('CLOSED');
    expect(closed.actualCostMinor).toBe(2500);
    await expect(
      transitionWorkOrder(adminContext, workOrder.id, { action: 'START' }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('requires a passed inspection before verifying safety-critical work', async () => {
    const { createMaintenanceRequest, transitionMaintenanceRequest } =
      await import('@/lib/facilities/requests');
    const { createWorkOrderFromRequest, transitionWorkOrder } =
      await import('@/lib/facilities/work-orders');
    const { completeInspection, createChecklistTemplate, createInspection } =
      await import('@/lib/facilities/preventive');
    const request = await createMaintenanceRequest(adminContext, {
      branchId: branchAId,
      facilityId: facilityAId,
      requestedByEmployeeId: employeeId,
      categoryId,
      description: 'Emergency lighting does not operate',
      priorityId: safetyPriorityId,
      safetyRisk: true,
      submit: true,
    });
    await transitionMaintenanceRequest(approverContext, request.id, { action: 'APPROVE' });
    const workOrder = await createWorkOrderFromRequest(adminContext, request.id, { approve: true });
    await transitionWorkOrder(adminContext, workOrder.id, {
      action: 'ASSIGN',
      assignedEmployeeId: employeeId,
    });
    await transitionWorkOrder(adminContext, workOrder.id, { action: 'START' });
    await transitionWorkOrder(adminContext, workOrder.id, {
      action: 'COMPLETE',
      completionNotes: 'Replaced emergency light battery',
    });
    await expect(
      transitionWorkOrder(adminContext, workOrder.id, { action: 'VERIFY' }),
    ).rejects.toMatchObject({ status: 409 });
    const template = await createChecklistTemplate(adminContext, {
      branchId: branchAId,
      code: 'EMERGENCY-LIGHT',
      nameEn: 'Emergency lighting inspection',
      nameAr: 'فحص إنارة الطوارئ',
      checklistType: 'SAFETY',
      items: [
        {
          itemEn: 'Emergency light operates on battery',
          itemAr: 'تعمل إنارة الطوارئ على البطارية',
          safetyCritical: true,
        },
      ],
    });
    const inspection = await createInspection(adminContext, {
      branchId: branchAId,
      facilityId: facilityAId,
      workOrderId: workOrder.id,
      templateId: template.id,
      inspectorEmployeeId: employeeId,
    });
    await completeInspection(adminContext, inspection.id, {
      items: [{ sequence: 1, result: 'PASS' }],
    });
    const verified = await transitionWorkOrder(adminContext, workOrder.id, { action: 'VERIFY' });
    expect(verified.status).toBe('VERIFIED');
  });

  it('loads dashboard counters and every admin list used by the UI', async () => {
    const { getMaintenanceDashboard, generateMaintenanceReport } =
      await import('@/lib/facilities/reports');
    const dashboard = await getMaintenanceDashboard(adminContext);
    expect(dashboard.counters.underMaintenance).toBeGreaterThanOrEqual(0);
    for (const report of [
      'FACILITY_DIRECTORY',
      'REQUESTS',
      'WORK_ORDERS',
      'PREVENTIVE_COMPLIANCE',
      'OVERDUE_MAINTENANCE',
      'TECHNICIAN_WORKLOAD',
      'CONTRACTOR_PERFORMANCE',
      'SPARE_PARTS',
      'COSTS',
      'DOWNTIME',
      'WARRANTY_EXPIRY',
    ] as const) {
      const result = await generateMaintenanceReport(adminContext, { report, branchId: branchAId });
      expect(result.title.length).toBeGreaterThan(0);
      expect(Array.isArray(result.rows)).toBe(true);
    }
    const { listFacilities, listFacilityAvailability } =
      await import('@/lib/facilities/facilities');
    const { listMaintenanceRequests } = await import('@/lib/facilities/requests');
    const { listWorkOrders } = await import('@/lib/facilities/work-orders');
    const { listPreventivePlans, listInspections } = await import('@/lib/facilities/preventive');
    const { listMaintenanceContracts } = await import('@/lib/facilities/work-orders');
    const { listMaintenanceTeams } = await import('@/lib/facilities/settings');
    expect((await listFacilities(adminContext)).total).toBeGreaterThanOrEqual(1);
    expect((await listFacilityAvailability(adminContext)).length).toBeGreaterThanOrEqual(1);
    expect(
      (await listMaintenanceRequests(adminContext, {})).requests.length,
    ).toBeGreaterThanOrEqual(1);
    expect((await listWorkOrders(adminContext, {})).workOrders.length).toBeGreaterThanOrEqual(1);
    expect((await listPreventivePlans(adminContext, {})).length).toBeGreaterThanOrEqual(0);
    expect((await listInspections(adminContext, {})).length).toBeGreaterThanOrEqual(1);
    expect((await listMaintenanceTeams(adminContext, branchAId)).length).toBeGreaterThanOrEqual(0);
    expect((await listMaintenanceContracts(adminContext, {})).length).toBeGreaterThanOrEqual(0);
  });

  it('prevents two concurrent approvals from both succeeding', async () => {
    const { createMaintenanceRequest, transitionMaintenanceRequest } =
      await import('@/lib/facilities/requests');
    const request = await createMaintenanceRequest(adminContext, {
      branchId: branchAId,
      facilityId: facilityAId,
      requestedByEmployeeId: employeeId,
      categoryId,
      description: 'Concurrent approval test request',
      priorityId,
      submit: true,
    });
    const results = await Promise.allSettled([
      transitionMaintenanceRequest(approverContext, request.id, { action: 'APPROVE' }),
      transitionMaintenanceRequest(secondApproverContext, request.id, { action: 'APPROVE' }),
    ]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1);
  });

  it('preserves event history and prevents deleting approved records through ordinary flows', async () => {
    const events = await prisma.maintenanceEvent.count({ where: { organizationId } });
    expect(events).toBeGreaterThan(10);
    const closed = await prisma.workOrder.findFirst({
      where: { organizationId, status: 'CLOSED' },
      include: { history: true },
    });
    expect(closed).not.toBeNull();
    expect(closed!.history.length).toBeGreaterThanOrEqual(5);
    const { transitionWorkOrder } = await import('@/lib/facilities/work-orders');
    await expect(
      transitionWorkOrder(adminContext, closed!.id, { action: 'START' }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('restricts report access and cost visibility to authorized permissions', async () => {
    const { generateMaintenanceReport } = await import('@/lib/facilities/reports');
    await expect(
      generateMaintenanceReport(branchBContext, { report: 'FACILITY_DIRECTORY' }),
    ).rejects.toMatchObject({ status: 403 });
    const report = await generateMaintenanceReport(adminContext, {
      report: 'COSTS',
      branchId: branchAId,
    });
    expect(report.rows.length).toBeGreaterThanOrEqual(1);
    expect(MAINTENANCE_PERMISSIONS.reportExport).toBe('maintenance.report.export');
  });
});
