import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import { SecurityError } from '../security/errors';
import { hasPermission } from '../security/authorization';
import { getExecutiveDashboard, type ExecutiveDashboard } from '../reporting/executive';
import { getDataQualityReport } from '../reporting/quality';
import { resolveScope, type ReportingScope } from '../reporting/shared';
import { REPORTING_PERMISSIONS } from '../reporting/constants';
import { getReportingPreferences } from '../reporting/reports';

export interface OwnerPortal {
  generatedAt: string;
  scope: ReportingScope;
  organization: { id: string; nameEn: string; nameAr: string };
  currencyPrecision: number;
  branches: Array<{ id: string; nameEn: string; nameAr: string; students: number }>;
  executive: ExecutiveDashboard;
  quality: Awaited<ReturnType<typeof getDataQualityReport>> | null;
  followUps: Array<{
    id: string;
    reference: string;
    subject: string;
    priority: string;
    status: string;
    branchNameEn: string;
    branchNameAr: string;
    submittedAt: string;
  }>;
  announcements: Array<{
    id: string;
    reference: string;
    titleEn: string;
    titleAr: string;
    publishedAt: string | null;
  }>;
  notes: string[];
}

function assertOwnerAccess(context: AuthContext): void {
  if (!context.allBranches) {
    throw new SecurityError(403, 'forbidden', 'Owner portal requires all-branch access');
  }
  if (!hasPermission(context, REPORTING_PERMISSIONS.dashboardView)) {
    throw new SecurityError(403, 'forbidden', 'Owner portal requires reporting access');
  }
  if (!hasPermission(context, REPORTING_PERMISSIONS.financeView)) {
    throw new SecurityError(403, 'forbidden', 'Owner portal requires finance reporting access');
  }
  if (!hasPermission(context, REPORTING_PERMISSIONS.hrView)) {
    throw new SecurityError(403, 'forbidden', 'Owner portal requires HR reporting access');
  }
}

export async function getOwnerPortal(
  context: AuthContext,
  input: { from?: string | null; to?: string | null; academicYearId?: string | null } = {},
): Promise<OwnerPortal> {
  assertOwnerAccess(context);
  const scope = await resolveScope(context, {
    ...input,
    defaultRangeDays: 30,
  });
  const reportingPreferences = await getReportingPreferences(context);
  const [organization, executive] = await Promise.all([
    withSqliteRetry(() =>
      prisma.organization.findUnique({
        where: { id: context.user.organizationId },
        select: { id: true, nameEn: true, nameAr: true, currencyPrecision: true },
      }),
    ),
    getExecutiveDashboard(
      context,
      scope,
      reportingPreferences.visibleKpis,
      reportingPreferences.widgetOrder,
    ),
  ]);
  if (!organization)
    throw new SecurityError(404, 'organization_not_found', 'Organization not found');

  const quality = hasPermission(context, REPORTING_PERMISSIONS.dataQualityView)
    ? await getDataQualityReport(context, scope)
    : null;

  const [followUps, announcements, branches] = await Promise.all([
    hasPermission(context, 'communications.request.view')
      ? withSqliteRetry(() =>
          prisma.communicationRequest.findMany({
            where: {
              organizationId: context.user.organizationId,
              branchId: { in: scope.branchIds },
              status: { notIn: ['CLOSED', 'CANCELLED', 'RESOLVED'] },
              priority: { in: ['HIGH', 'URGENT'] },
            },
            include: { branch: { select: { nameEn: true, nameAr: true } } },
            orderBy: [{ priority: 'desc' }, { submittedAt: 'asc' }],
            take: 20,
          }),
        )
      : Promise.resolve([]),
    hasPermission(context, 'communications.announcement.view')
      ? withSqliteRetry(() =>
          prisma.announcement.findMany({
            where: {
              organizationId: context.user.organizationId,
              status: 'PUBLISHED',
              OR: [{ branchId: null }, { branchId: { in: scope.branchIds } }],
            },
            select: {
              id: true,
              reference: true,
              titleEn: true,
              titleAr: true,
              publishedAt: true,
            },
            orderBy: { publishedAt: 'desc' },
            take: 5,
          }),
        )
      : Promise.resolve([]),
    withSqliteRetry(() =>
      prisma.branch.findMany({
        where: {
          organizationId: context.user.organizationId,
          id: { in: scope.branchIds },
          isActive: true,
        },
        select: { id: true, nameEn: true, nameAr: true },
        orderBy: { nameEn: 'asc' },
      }),
    ),
  ]);

  const studentsByBranch = new Map(
    (executive.breakdowns.studentsByBranch ?? []).map((row) => [
      String(row.group),
      Number(row.count),
    ]),
  );
  return {
    generatedAt: new Date().toISOString(),
    scope,
    organization,
    currencyPrecision: organization.currencyPrecision,
    branches: branches.map((branch) => ({
      ...branch,
      students: studentsByBranch.get(branch.nameEn) ?? 0,
    })),
    executive: {
      ...executive,
      cards: executive.cards,
    },
    quality,
    followUps: followUps.map((item) => ({
      id: item.id,
      reference: item.requestNumber,
      subject: item.subject,
      priority: item.priority,
      status: item.status,
      branchNameEn: item.branch.nameEn,
      branchNameAr: item.branch.nameAr,
      submittedAt: item.submittedAt.toISOString(),
    })),
    announcements: announcements.map((item) => ({
      id: item.id,
      reference: item.reference,
      titleEn: item.titleEn,
      titleAr: item.titleAr,
      publishedAt: item.publishedAt?.toISOString() ?? null,
    })),
    notes: [
      'The owner portal is read-only. Operational changes remain in the authorized department workspace.',
      'No profit, tax, or payroll payment figure is inferred. Finance cards are billed, collected, outstanding, and refund amounts only.',
      'Executive follow-up uses the existing communications request queue. A dedicated decision register is not implemented.',
    ],
  };
}
