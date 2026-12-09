// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PrismaClient } from '@/src/generated/prisma/client';
import type { AuthContext } from '@/lib/security/session';
import {
  createOrganization,
  createRole,
  createTestDatabase,
  createTestUser,
  type TestDatabase,
} from '../security/helpers';
import { OWNER_PERMISSIONS } from '@/lib/owner/constants';

type User = Awaited<ReturnType<typeof createTestUser>>;
type TestUser = User;

function contextFor(
  user: TestUser,
  permissions: readonly string[],
  branchIds: readonly string[],
  allBranches: boolean,
): AuthContext {
  return {
    sessionId: `session-${user.id}`,
    user: {
      id: user.id,
      organizationId: user.organizationId,
      email: user.email,
      nameEn: user.nameEn,
      nameAr: user.nameAr,
      category: 'admin',
      mustChangePassword: false,
      defaultBranchId: branchIds[0] ?? null,
      personProfileId: null,
      isActive: true,
      allBranches,
      roles: [],
      permissions: [...permissions],
      branchIds: [...branchIds],
    },
    permissions: new Set(permissions),
    roleCodes: new Set(),
    branchIds: new Set(branchIds),
    allBranches,
    csrfTokenHash: 'test',
    absoluteExpiresAt: new Date(Date.now() + 3_600_000),
  };
}

async function expectRejected(operation: Promise<unknown>, code: string) {
  try {
    await operation;
  } catch (error) {
    expect((error as { code?: string }).code).toBe(code);
    return;
  }
  throw new Error(`Expected rejection with ${code}`);
}

describe('owner executive authority', () => {
  let database: TestDatabase;
  let prisma: PrismaClient;
  let organizationId: string;
  let branch1: string;
  let branch2: string;
  let ownerA: TestUser;
  let ownerB: TestUser;
  let admin: TestUser;
  let requester: TestUser;
  let reviewer: TestUser;
  let delegate: TestUser;
  let viewer: TestUser;
  let reportViewer: TestUser;
  let outsider: TestUser;
  let ownerAContext: AuthContext;
  let ownerBContext: AuthContext;
  let adminContext: AuthContext;
  let requesterContext: AuthContext;
  let reviewerContext: AuthContext;
  let delegateContext: AuthContext;
  let viewerContext: AuthContext;
  let reportViewerContext: AuthContext;
  let outsiderContext: AuthContext;
  let services: {
    grant: typeof import('@/lib/owner/authority');
    approvals: typeof import('@/lib/owner/approvals');
    budgets: typeof import('@/lib/owner/budgets');
    decisions: typeof import('@/lib/owner/decisions');
    delegations: typeof import('@/lib/owner/delegations');
    oversight: typeof import('@/lib/owner/oversight');
  };

  beforeAll(async () => {
    database = await createTestDatabase('owner-authority');
    prisma = database.prisma;
    const organization = await createOrganization(prisma, 'owner-authority');
    organizationId = organization.organizationId;
    branch1 = organization.branchId;
    const branch = await prisma.branch.create({
      data: {
        organizationId,
        code: 'SECOND',
        nameEn: 'Second Branch',
        nameAr: 'الفرع الثاني',
      },
    });
    branch2 = branch.id;

    const allPermissions = Object.values(OWNER_PERMISSIONS);
    const ownerRole = await createRole(prisma, organizationId, 'owner', allPermissions);
    const adminRole = await createRole(prisma, organizationId, 'admin', allPermissions);
    const requesterRole = await createRole(prisma, organizationId, 'requester', [
      OWNER_PERMISSIONS.approvalCreate,
      OWNER_PERMISSIONS.approvalView,
      OWNER_PERMISSIONS.decisionAcknowledge,
    ]);
    const reviewerRole = await createRole(prisma, organizationId, 'reviewer', [
      OWNER_PERMISSIONS.approvalReview,
      OWNER_PERMISSIONS.approvalView,
    ]);
    const delegateRole = await createRole(prisma, organizationId, 'delegate', [
      OWNER_PERMISSIONS.approvalDecide,
      OWNER_PERMISSIONS.approvalView,
      OWNER_PERMISSIONS.portalView,
    ]);
    const viewerRole = await createRole(prisma, organizationId, 'viewer', [
      OWNER_PERMISSIONS.approvalView,
    ]);
    const reportRole = await createRole(prisma, organizationId, 'report_viewer', [
      OWNER_PERMISSIONS.reportView,
    ]);

    ownerA = await createTestUser(prisma, {
      organizationId,
      email: 'owner-a@example.test',
      roleId: ownerRole.id,
      allBranches: true,
    });
    ownerB = await createTestUser(prisma, {
      organizationId,
      email: 'owner-b@example.test',
      roleId: ownerRole.id,
      allBranches: true,
    });
    admin = await createTestUser(prisma, {
      organizationId,
      email: 'admin@example.test',
      roleId: adminRole.id,
      allBranches: true,
    });
    requester = await createTestUser(prisma, {
      organizationId,
      email: 'requester@example.test',
      roleId: requesterRole.id,
      branchId: branch1,
    });
    reviewer = await createTestUser(prisma, {
      organizationId,
      email: 'reviewer@example.test',
      roleId: reviewerRole.id,
      branchId: branch1,
    });
    delegate = await createTestUser(prisma, {
      organizationId,
      email: 'delegate@example.test',
      roleId: delegateRole.id,
      branchId: branch1,
    });
    viewer = await createTestUser(prisma, {
      organizationId,
      email: 'viewer@example.test',
      roleId: viewerRole.id,
      branchId: branch1,
    });
    reportViewer = await createTestUser(prisma, {
      organizationId,
      email: 'report-viewer@example.test',
      roleId: reportRole.id,
      allBranches: true,
    });
    outsider = await createTestUser(prisma, {
      organizationId,
      email: 'outsider@example.test',
      roleId: requesterRole.id,
      branchId: branch2,
    });

    ownerAContext = contextFor(ownerA, allPermissions, [branch1, branch2], true);
    ownerBContext = contextFor(ownerB, allPermissions, [branch1, branch2], true);
    adminContext = contextFor(admin, allPermissions, [branch1, branch2], true);
    requesterContext = contextFor(
      requester,
      [
        OWNER_PERMISSIONS.approvalCreate,
        OWNER_PERMISSIONS.approvalView,
        OWNER_PERMISSIONS.decisionAcknowledge,
      ],
      [branch1],
      false,
    );
    reviewerContext = contextFor(
      reviewer,
      [OWNER_PERMISSIONS.approvalReview, OWNER_PERMISSIONS.approvalView],
      [branch1],
      false,
    );
    delegateContext = contextFor(
      delegate,
      [
        OWNER_PERMISSIONS.approvalDecide,
        OWNER_PERMISSIONS.approvalView,
        OWNER_PERMISSIONS.portalView,
      ],
      [branch1],
      false,
    );
    viewerContext = contextFor(viewer, [OWNER_PERMISSIONS.approvalView], [branch1], false);
    reportViewerContext = contextFor(
      reportViewer,
      [OWNER_PERMISSIONS.reportView],
      [branch1, branch2],
      true,
    );
    outsiderContext = contextFor(
      outsider,
      [OWNER_PERMISSIONS.approvalCreate, OWNER_PERMISSIONS.approvalView],
      [branch2],
      false,
    );

    services = {
      grant: await import('@/lib/owner/authority'),
      approvals: await import('@/lib/owner/approvals'),
      budgets: await import('@/lib/owner/budgets'),
      decisions: await import('@/lib/owner/decisions'),
      delegations: await import('@/lib/owner/delegations'),
      oversight: await import('@/lib/owner/oversight'),
    };
    await services.grant.grantOwnerAuthority(adminContext, {
      userId: ownerA.id,
      notes: 'Bootstrap owner',
    });
    await services.grant.grantOwnerAuthority(ownerAContext, {
      userId: ownerB.id,
      notes: 'Second owner',
    });
  }, 120_000);

  afterAll(async () => {
    await database?.close();
  });

  async function createPendingRequest(amountMinor = 100) {
    return services.approvals.createApprovalRequest(requesterContext, {
      categoryCode: 'OTHER',
      branchId: branch1,
      requestType: 'ADMIN_REQUEST',
      descriptionEn: 'Owner approval test request',
      descriptionAr: 'طلب اختبار اعتماد المالك',
      justification: 'A clear business justification for the test approval request',
      amountMinor,
      currencyCode: 'USD',
      submit: true,
    });
  }

  it('requires explicit owner authority in addition to the permission', async () => {
    const request = await createPendingRequest();
    await expectRejected(
      services.approvals.performApprovalAction(adminContext, request.id, { action: 'APPROVE' }),
      'owner_authority_required',
    );
    const approved = await services.approvals.performApprovalAction(ownerAContext, request.id, {
      action: 'APPROVE',
      reason: 'Approved by owner',
    });
    expect(approved.status).toBe('APPROVED');
    expect(approved.decisionBy).toBe(ownerA.id);
    const audit = await prisma.auditLog.findFirst({
      where: { entityId: request.id, action: 'owner.approval.approved' },
    });
    expect(audit).not.toBeNull();
  });

  it('enforces segregation of duties and supports configured self-approval exception', async () => {
    const request = await services.approvals.createApprovalRequest(ownerAContext, {
      categoryCode: 'OTHER',
      branchId: branch1,
      requestType: 'OWNER_REQUEST',
      descriptionEn: 'Owner self approval test',
      justification: 'A clear business justification for the self approval test',
      amountMinor: 10,
      currencyCode: 'USD',
      submit: true,
    });
    await expectRejected(
      services.approvals.performApprovalAction(ownerAContext, request.id, {
        action: 'APPROVE',
        reason: 'Self approval',
      }),
      'segregation_of_duties',
    );
    await services.grant.updateOwnerSettings(ownerAContext, {
      segregationOfDuties: true,
      allowSelfApproval: true,
      requireDecisionAck: true,
      requireExecutionProof: true,
    });
    const approved = await services.approvals.performApprovalAction(ownerAContext, request.id, {
      action: 'APPROVE',
      reason: 'Documented owner exception',
    });
    expect(approved.status).toBe('APPROVED');
    const exception = await prisma.ownerApprovalAction.findFirst({
      where: { requestId: request.id, action: 'SELF_APPROVAL_EXCEPTION' },
    });
    expect(exception).not.toBeNull();
  });

  it('runs budget submission, review, approval, line commitment and over-budget control', async () => {
    const budget = await services.budgets.createBudget(ownerAContext, {
      branchId: branch1,
      fiscalYear: 2026,
      nameEn: 'Operating budget',
      nameAr: 'الموازنة التشغيلية',
      currencyCode: 'USD',
      lines: [
        { code: 'SUPPLIES', nameEn: 'Supplies', nameAr: 'مستلزمات', amountMinor: 1000 },
        { code: 'SERVICES', nameEn: 'Services', nameAr: 'خدمات', amountMinor: 500 },
      ],
    });
    const submitted = await services.budgets.submitBudget(ownerAContext, budget.id);
    const budgetRequest = await prisma.ownerApprovalRequest.findUniqueOrThrow({
      where: { id: submitted.approvalRequestId },
    });
    expect(budgetRequest.status).toBe('DEPARTMENT_REVIEW');
    await services.approvals.performApprovalAction(reviewerContext, budgetRequest.id, {
      action: 'REVIEW',
      reviewStage: 'DEPARTMENT',
    });
    await services.approvals.performApprovalAction(ownerAContext, budgetRequest.id, {
      action: 'APPROVE',
      reason: 'Budget approved',
    });
    const approvedBudget = await prisma.financeBudget.findUniqueOrThrow({
      where: { id: budget.id },
    });
    expect(approvedBudget.status).toBe('APPROVED');
    const line = await prisma.financeBudgetLine.findFirstOrThrow({
      where: { budgetId: budget.id, code: 'SUPPLIES' },
    });

    const first = await services.approvals.createApprovalRequest(requesterContext, {
      categoryCode: 'EXPENDITURE',
      branchId: branch1,
      requestType: 'SUPPLIES_PURCHASE',
      descriptionEn: 'Purchase supplies',
      justification: 'Required classroom supplies for the term',
      amountMinor: 600,
      currencyCode: 'USD',
      budgetLineId: line.id,
      submit: true,
    });
    await services.approvals.performApprovalAction(reviewerContext, first.id, {
      action: 'REVIEW',
      reviewStage: 'DEPARTMENT',
    });
    const firstApproved = await services.approvals.performApprovalAction(ownerAContext, first.id, {
      action: 'APPROVE',
      reason: 'Within budget',
    });
    expect(firstApproved.status).toBe('APPROVED');

    const overrun = await services.approvals.createApprovalRequest(requesterContext, {
      categoryCode: 'EXPENDITURE',
      branchId: branch1,
      requestType: 'EXTRA_SUPPLIES',
      descriptionEn: 'Extra supplies',
      justification: 'Additional supplies requested after the first approval',
      amountMinor: 600,
      currencyCode: 'USD',
      budgetLineId: line.id,
      submit: true,
    });
    expect(overrun.budgetOverrun).toBe(true);
    await services.approvals.performApprovalAction(reviewerContext, overrun.id, {
      action: 'REVIEW',
      reviewStage: 'DEPARTMENT',
    });
    await expectRejected(
      services.approvals.performApprovalAction(ownerAContext, overrun.id, {
        action: 'APPROVE',
        reason: 'Trying to overrun',
      }),
      'budget_override_reason_required',
    );
    const overrunApproved = await services.approvals.performApprovalAction(
      ownerAContext,
      overrun.id,
      {
        action: 'APPROVE',
        reason: 'Owner override',
        budgetOverrideReason: 'Emergency classroom requirement',
      },
    );
    expect(overrunApproved.status).toBe('APPROVED');
  });

  it('approves a budget transfer and updates both lines in one transaction', async () => {
    const budget = await prisma.financeBudget.findFirstOrThrow({
      where: { organizationId, fiscalYear: 2026, status: 'APPROVED' },
      include: { lines: true },
    });
    const from = budget.lines.find((line) => line.code === 'SERVICES')!;
    const to = budget.lines.find((line) => line.code === 'SUPPLIES')!;
    const transfer = await services.budgets.createBudgetTransfer(ownerAContext, budget.id, {
      fromLineId: from.id,
      toLineId: to.id,
      amountMinor: 100,
      reason: 'Move unused service funds to supplies',
    });
    const submitted = await services.budgets.submitBudgetTransfer(ownerAContext, transfer.id);
    const request = await prisma.ownerApprovalRequest.findUniqueOrThrow({
      where: { id: submitted.approvalRequestId },
    });
    await services.approvals.performApprovalAction(reviewerContext, request.id, {
      action: 'REVIEW',
      reviewStage: 'FINANCIAL',
    });
    await services.approvals.performApprovalAction(ownerAContext, request.id, {
      action: 'APPROVE',
      reason: 'Transfer approved',
    });
    const updatedFrom = await prisma.financeBudgetLine.findUniqueOrThrow({
      where: { id: from.id },
    });
    const updatedTo = await prisma.financeBudgetLine.findUniqueOrThrow({ where: { id: to.id } });
    expect(updatedFrom.amountMinor).toBe(400);
    expect(updatedTo.amountMinor).toBe(1100);
    const updatedTransfer = await prisma.financeBudgetTransfer.findUniqueOrThrow({
      where: { id: transfer.id },
    });
    expect(updatedTransfer.status).toBe('APPROVED');
  });

  it('delegates bounded approval authority and rejects expired, revoked, over-limit, or mismatched delegations', async () => {
    const request = await createPendingRequest(100);
    const delegation = await services.delegations.createDelegation(ownerAContext, {
      delegateUserId: delegate.id,
      categoryCode: 'OTHER',
      branchId: branch1,
      allBranches: false,
      maxAmountMinor: 100,
      currencyCode: 'USD',
      startsAt: new Date(Date.now() - 60_000),
      endsAt: new Date(Date.now() + 86_400_000),
      notes: 'Temporary approval delegation',
    });
    const delegatedApproval = await services.approvals.performApprovalAction(
      delegateContext,
      request.id,
      {
        action: 'APPROVE',
        reason: 'Approved under delegation',
      },
    );
    expect(delegatedApproval.status).toBe('APPROVED');
    const action = await prisma.ownerApprovalAction.findFirstOrThrow({
      where: { requestId: request.id, action: 'APPROVE' },
    });
    expect(action.delegationId).toBe(delegation.id);

    const overLimit = await createPendingRequest(200);
    await expectRejected(
      services.approvals.performApprovalAction(delegateContext, overLimit.id, {
        action: 'APPROVE',
        reason: 'Over limit',
      }),
      'delegation_limit_exceeded',
    );

    const mismatched = await services.approvals.createApprovalRequest(requesterContext, {
      categoryCode: 'ADMIN_DECISION',
      branchId: branch1,
      requestType: 'ADMIN_REQUEST',
      descriptionEn: 'Different category',
      justification: 'A different category should not use the OTHER delegation',
      amountMinor: 50,
      currencyCode: 'USD',
      submit: true,
    });
    await expectRejected(
      services.approvals.performApprovalAction(delegateContext, mismatched.id, {
        action: 'APPROVE',
        reason: 'Mismatched category',
      }),
      'owner_authority_required',
    );

    await services.delegations.revokeDelegation(ownerAContext, delegation.id, {
      reason: 'Delegation no longer needed',
    });
    const afterRevoke = await createPendingRequest(50);
    await expectRejected(
      services.approvals.performApprovalAction(delegateContext, afterRevoke.id, {
        action: 'APPROVE',
        reason: 'Revoked delegation',
      }),
      'owner_authority_required',
    );

    const expiredDelegation = await services.delegations.createDelegation(ownerAContext, {
      delegateUserId: delegate.id,
      categoryCode: 'OTHER',
      branchId: branch1,
      allBranches: false,
      maxAmountMinor: 100,
      currencyCode: 'USD',
      startsAt: new Date(Date.now() - 172_800_000),
      endsAt: new Date(Date.now() - 86_400_000),
      notes: 'Expired delegation',
    });
    expect(expiredDelegation.id).toBeTruthy();
    const expiredRequest = await createPendingRequest(50);
    await expectRejected(
      services.approvals.performApprovalAction(delegateContext, expiredRequest.id, {
        action: 'APPROVE',
        reason: 'Expired delegation',
      }),
      'delegation_expired',
    );
  });

  it('keeps owner decisions immutable after issue and requires acknowledgement and evidence', async () => {
    const decision = await services.decisions.createDecision(ownerAContext, {
      allBranches: true,
      titleEn: 'Improve parent communication',
      titleAr: 'تحسين التواصل مع أولياء الأمور',
      bodyEn: 'Implement a monthly parent communication review across all branches.',
      bodyAr: 'تنفيذ مراجعة شهرية للتواصل مع أولياء الأمور في جميع الفروع.',
      priority: 'HIGH',
      assignedToUserId: requester.id,
      dueDate: new Date(Date.now() + 86_400_000),
      scopeBranchIds: [],
      scopeDepartmentIds: [],
    });
    await services.decisions.performDecisionAction(ownerAContext, decision.id, { action: 'ISSUE' });
    await expectRejected(
      services.decisions.performDecisionAction(viewerContext, decision.id, {
        action: 'ACKNOWLEDGE',
      }),
      'forbidden',
    );
    const acknowledged = await services.decisions.performDecisionAction(
      requesterContext,
      decision.id,
      {
        action: 'ACKNOWLEDGE',
        note: 'Received',
      },
    );
    expect(acknowledged.status).toBe('ACKNOWLEDGED');
    const completed = await services.decisions.performDecisionAction(
      requesterContext,
      decision.id,
      {
        action: 'COMPLETE',
        completionEvidence: 'Monthly review scheduled and documented',
      },
    );
    expect(completed.status).toBe('COMPLETED');
    const eventCount = await prisma.ownerDecisionEvent.count({
      where: { decisionId: decision.id },
    });
    expect(eventCount).toBeGreaterThanOrEqual(4);
  });

  it('enforces branch isolation, confidential approval visibility, and export permission', async () => {
    await expectRejected(
      services.approvals.createApprovalRequest(requesterContext, {
        categoryCode: 'OTHER',
        branchId: branch2,
        requestType: 'CROSS_BRANCH',
        descriptionEn: 'Cross branch request',
        justification: 'This request must not be created across branches',
        amountMinor: 10,
        currencyCode: 'USD',
        submit: true,
      }),
      'forbidden',
    );
    await expectRejected(
      services.approvals.createApprovalRequest(outsiderContext, {
        categoryCode: 'OTHER',
        branchId: branch1,
        requestType: 'OUTSIDER',
        descriptionEn: 'Outsider request',
        justification: 'This request must not be created outside the user branch',
        amountMinor: 10,
        currencyCode: 'USD',
        submit: true,
      }),
      'forbidden',
    );

    const confidential = await services.approvals.createApprovalRequest(requesterContext, {
      categoryCode: 'SALARY_CHANGE',
      branchId: branch1,
      requestType: 'SALARY_CHANGE',
      descriptionEn: 'Confidential salary change',
      justification: 'Confidential salary adjustment requiring owner authority',
      amountMinor: 500,
      currencyCode: 'USD',
      submit: true,
    });
    const viewerList = await services.approvals.listApprovalRequests(viewerContext, {
      page: 1,
      pageSize: 100,
    });
    expect(viewerList.items.some((item) => item.id === confidential.id)).toBe(false);
    await expectRejected(
      services.approvals.getApprovalRequestById(viewerContext, confidential.id),
      'confidential_required',
    );
    await expectRejected(
      services.oversight.exportOwnerOversightCsv(reportViewerContext),
      'forbidden',
    );
  });

  it('supports return, resubmission, rejection, execution, completion, oversight and history', async () => {
    const request = await createPendingRequest(90);
    await expectRejected(
      services.approvals.performApprovalAction(ownerAContext, request.id, {
        action: 'RETURN',
        reason: '',
      }),
      'reason_required',
    );
    const returned = await services.approvals.performApprovalAction(ownerAContext, request.id, {
      action: 'RETURN',
      reason: 'Clarify the justification',
    });
    expect(returned.status).toBe('RETURNED_FOR_CORRECTION');
    const resubmitted = await services.approvals.performApprovalAction(
      requesterContext,
      request.id,
      {
        action: 'SUBMIT',
      },
    );
    expect(resubmitted.status).toBe('PENDING_OWNER');
    const rejected = await services.approvals.performApprovalAction(ownerAContext, request.id, {
      action: 'REJECT',
      reason: 'Not aligned with the approved plan',
    });
    expect(rejected.status).toBe('REJECTED');

    const executable = await createPendingRequest(80);
    const approved = await services.approvals.performApprovalAction(ownerAContext, executable.id, {
      action: 'APPROVE',
      reason: 'Approved for execution',
    });
    expect(approved.status).toBe('APPROVED');
    const executed = await services.approvals.performApprovalAction(ownerAContext, executable.id, {
      action: 'EXECUTE',
      executedAmountMinor: 80,
      executionReference: 'BANK-TRANSFER-001',
      reason: 'Paid by bank transfer',
    });
    expect(executed.status).toBe('IN_EXECUTION');
    const completed = await services.approvals.performApprovalAction(ownerAContext, executable.id, {
      action: 'COMPLETE',
      completionEvidence: 'Bank receipt attached to the finance file',
    });
    expect(completed.status).toBe('COMPLETED');

    const oversight = await services.oversight.getOwnerOversight(ownerAContext, 2026);
    expect(oversight.approvals.approved).toBeGreaterThanOrEqual(1);
    expect(oversight.approvals.rejected).toBeGreaterThanOrEqual(1);
    expect(oversight.decisions.completionRate).toBeGreaterThanOrEqual(0);
    const csv = await services.oversight.exportOwnerOversightCsv(ownerAContext);
    expect(csv).toContain('Pending approvals');
    const history = await services.oversight.getOwnerHistory(ownerAContext, {
      page: 1,
      pageSize: 50,
      type: 'APPROVAL',
    });
    expect(history.items.length).toBeGreaterThan(0);
  });

  it('allows only one of two simultaneous owner approvals to succeed', async () => {
    const request = await createPendingRequest(75);
    const results = await Promise.allSettled([
      services.approvals.performApprovalAction(ownerAContext, request.id, {
        action: 'APPROVE',
        reason: 'Concurrent approval A',
      }),
      services.approvals.performApprovalAction(ownerBContext, request.id, {
        action: 'APPROVE',
        reason: 'Concurrent approval B',
      }),
    ]);
    const fulfilled = results.filter((result) => result.status === 'fulfilled');
    expect(fulfilled).toHaveLength(1);
    const stored = await prisma.ownerApprovalRequest.findUniqueOrThrow({
      where: { id: request.id },
    });
    expect(stored.status).toBe('APPROVED');
    const approvalActions = await prisma.ownerApprovalAction.count({
      where: { requestId: request.id, action: 'APPROVE' },
    });
    expect(approvalActions).toBe(1);
  });
});
