import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import {
  REPORTING_AUDIT_ACTIONS,
  REPORTING_CATEGORY_PERMISSIONS,
  REPORTING_PERMISSIONS,
} from './constants';
import {
  assertCategoryPermission,
  assertPermission,
  canViewAnyReport,
  accessibleBranchIds,
  parseJsonArray,
  parseJsonObject,
  recordReportingAudit,
  reportingError,
  resolveScope,
  scopePayload,
} from './shared';
import { getReportDefinition, REPORT_CATALOG } from './catalog';
import { getCustomDataSource, CUSTOM_DATA_SOURCES } from './sources';
import { runCustomReport, type CustomInput } from './custom';
import { runModuleReport } from './module-runner';
import { runAcademicReport } from './academic-reports';
import { runExamReport } from './exam-reports';
import type { ReportResult } from './types';
import { savedReportSchema } from './schemas';

interface RunInput {
  reportKey: string;
  branchId?: string;
  from?: string;
  to?: string;
  academicYearId?: string;
  termId?: string;
  filters?: Record<string, string | number | boolean | null>;
}

export async function runReport(context: AuthContext, input: RunInput): Promise<ReportResult> {
  const definition = getReportDefinition(input.reportKey);
  if (!definition) throw reportingError(404, 'report_not_found', 'Report definition was not found');
  assertCategoryPermission(context, definition.category);
  const scope = await resolveScope(context, input);
  let result: ReportResult;
  if (definition.runner.kind === 'custom') {
    const key = definition.runner.report;
    if (
      key === 'academic-enrollment' ||
      key === 'student-distribution' ||
      key === 'admissions' ||
      key === 'student-status' ||
      key === 'transfers' ||
      key === 'withdrawals'
    ) {
      result = await runAcademicReport(context, scope, key);
    } else {
      result = await runExamReport(context, scope, key);
    }
  } else {
    result = await runModuleReport(context, scope, definition, input.filters);
  }
  await recordReportingAudit(prisma, {
    context,
    branchId: scope.branchId,
    action: REPORTING_AUDIT_ACTIONS.reportViewed,
    entityType: 'ReportingReport',
    entityId: definition.key,
    details: { scope: scopePayload(scope), filters: input.filters ?? {} },
  });
  return result;
}

export function listCatalog(context: AuthContext) {
  return REPORT_CATALOG.filter((definition) =>
    context.permissions.has(REPORTING_CATEGORY_PERMISSIONS[definition.category]),
  ).map((definition) => ({
    key: definition.key,
    category: definition.category,
    titleEn: definition.titleEn,
    titleAr: definition.titleAr,
    descriptionEn: definition.descriptionEn,
    descriptionAr: definition.descriptionAr,
  }));
}

export function listCustomSources(context: AuthContext) {
  return CUSTOM_DATA_SOURCES.filter((source) => context.permissions.has(source.permission)).map(
    (source) => ({
      key: source.key,
      labelEn: source.labelEn,
      labelAr: source.labelAr,
      category: source.category,
      fields: source.fields,
    }),
  );
}

export async function getReportOptions(context: AuthContext) {
  if (!canViewAnyReport(context)) throw reportingError(403, 'forbidden', 'You cannot view reports');
  const branchIds = await accessibleBranchIds(context);
  const [branches, academicYears, terms] = await Promise.all([
    withSqliteRetry(() =>
      prisma.branch.findMany({
        where: {
          organizationId: context.user.organizationId,
          id: { in: branchIds },
          isActive: true,
        },
        select: { id: true, nameEn: true, nameAr: true },
        orderBy: { nameEn: 'asc' },
      }),
    ),
    withSqliteRetry(() =>
      prisma.academicYear.findMany({
        where: { organizationId: context.user.organizationId },
        select: { id: true, name: true, startsOn: true, endsOn: true, isActive: true },
        orderBy: { startsOn: 'desc' },
        take: 30,
      }),
    ),
    withSqliteRetry(() =>
      prisma.academicTerm.findMany({
        where: { organizationId: context.user.organizationId },
        select: { id: true, academicYearId: true, nameEn: true, nameAr: true, displayOrder: true },
        orderBy: [{ academicYearId: 'desc' }, { displayOrder: 'asc' }],
        take: 100,
      }),
    ),
  ]);
  return {
    branches,
    academicYears,
    terms,
    catalog: listCatalog(context),
    customSources: listCustomSources(context),
  };
}

export async function runCustom(
  context: AuthContext,
  input: CustomInput & Omit<RunInput, 'reportKey'>,
): Promise<ReportResult> {
  const scope = await resolveScope(context, input);
  const result = await runCustomReport(context, scope, input);
  await recordReportingAudit(prisma, {
    context,
    branchId: scope.branchId,
    action: REPORTING_AUDIT_ACTIONS.reportViewed,
    entityType: 'ReportingCustomReport',
    entityId: input.dataSource,
    details: { scope: scopePayload(scope), columns: input.columns },
  });
  return result;
}

export interface SavedReportView {
  id: string;
  nameEn: string;
  nameAr: string;
  descriptionEn: string | null;
  descriptionAr: string | null;
  category: string;
  dataSource: string;
  columns: string[];
  filters: Record<string, unknown>;
  groupBy: string | null;
  aggregations: Array<{ field: string; operation: string }>;
  sortBy: string | null;
  sortDirection: string;
  isShared: boolean;
  sharedRoleCodes: string[];
  ownerUserId: string;
  updatedAt: string;
}

function viewSaved(row: {
  id: string;
  nameEn: string;
  nameAr: string;
  descriptionEn: string | null;
  descriptionAr: string | null;
  category: string;
  dataSource: string;
  columnsJson: string;
  filtersJson: string;
  groupBy: string | null;
  aggregationsJson: string;
  sortBy: string | null;
  sortDirection: string;
  isShared: boolean;
  sharedRoleCodesJson: string;
  ownerUserId: string;
  updatedAt: Date;
}): SavedReportView {
  let aggregations: Array<{ field: string; operation: string }> = [];
  try {
    const parsed: unknown = JSON.parse(row.aggregationsJson);
    if (Array.isArray(parsed)) {
      aggregations = parsed.filter(
        (item): item is { field: string; operation: string } =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof (item as { field?: unknown }).field === 'string' &&
          typeof (item as { operation?: unknown }).operation === 'string',
      );
    }
  } catch {
    aggregations = [];
  }
  return {
    id: row.id,
    nameEn: row.nameEn,
    nameAr: row.nameAr,
    descriptionEn: row.descriptionEn,
    descriptionAr: row.descriptionAr,
    category: row.category,
    dataSource: row.dataSource,
    columns: parseJsonArray(row.columnsJson),
    filters: parseJsonObject(row.filtersJson),
    groupBy: row.groupBy,
    aggregations,
    sortBy: row.sortBy,
    sortDirection: row.sortDirection,
    isShared: row.isShared,
    sharedRoleCodes: parseJsonArray(row.sharedRoleCodesJson),
    ownerUserId: row.ownerUserId,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function canAccessSaved(
  context: AuthContext,
  row: { ownerUserId: string; isShared: boolean; sharedRoleCodesJson: string; category: string },
): boolean {
  if (row.ownerUserId === context.user.id) return true;
  if (!row.isShared) return false;
  if (
    !context.permissions.has(
      REPORTING_CATEGORY_PERMISSIONS[row.category as keyof typeof REPORTING_CATEGORY_PERMISSIONS] ??
        '',
    )
  )
    return false;
  const roles = parseJsonArray(row.sharedRoleCodesJson);
  return roles.some((role) => context.roleCodes.has(role));
}

export async function listSavedReports(context: AuthContext) {
  if (!canViewAnyReport(context)) throw reportingError(403, 'forbidden', 'You cannot view reports');
  const rows = await withSqliteRetry(() =>
    prisma.reportingSavedReport.findMany({
      where: { organizationId: context.user.organizationId, isActive: true },
      orderBy: { updatedAt: 'desc' },
      take: 200,
    }),
  );
  return rows.filter((row) => canAccessSaved(context, row)).map(viewSaved);
}

async function getSavedRow(context: AuthContext, id: string) {
  const row = await withSqliteRetry(() =>
    prisma.reportingSavedReport.findFirst({
      where: { id, organizationId: context.user.organizationId, isActive: true },
    }),
  );
  if (!row || !canAccessSaved(context, row)) {
    throw reportingError(404, 'definition_not_found', 'Saved report was not found');
  }
  return row;
}

export async function createSavedReport(context: AuthContext, input: unknown) {
  assertPermission(context, 'reporting.definitions.save');
  const parsed = savedReportSchema.parse(input);
  const source = getCustomDataSource(parsed.dataSource);
  if (!source)
    throw reportingError(400, 'invalid_data_source', 'The selected data source is not available');
  if (!context.permissions.has(source.permission))
    throw reportingError(403, 'forbidden', 'You cannot use this data source');
  if (source.category !== parsed.category)
    throw reportingError(400, 'category_mismatch', 'The category does not match the data source');
  const allowed = new Set(source.fields.map((field) => field.key));
  if (parsed.columns.some((column) => !allowed.has(column)))
    throw reportingError(400, 'invalid_column', 'A selected column is not permitted');
  if (parsed.groupBy && !allowed.has(parsed.groupBy))
    throw reportingError(400, 'invalid_group', 'The grouping field is not permitted');
  const row = await withSqliteRetry(() =>
    prisma.reportingSavedReport.create({
      data: {
        organizationId: context.user.organizationId,
        ownerUserId: context.user.id,
        nameEn: parsed.nameEn,
        nameAr: parsed.nameAr,
        descriptionEn: parsed.descriptionEn,
        descriptionAr: parsed.descriptionAr,
        category: parsed.category,
        dataSource: parsed.dataSource,
        columnsJson: JSON.stringify(parsed.columns),
        filtersJson: JSON.stringify(parsed.filters ?? {}),
        groupBy: parsed.groupBy,
        aggregationsJson: JSON.stringify(parsed.aggregations ?? []),
        sortBy: parsed.sortBy,
        sortDirection: parsed.sortDirection ?? 'asc',
        isShared: parsed.isShared ?? false,
        sharedRoleCodesJson: JSON.stringify(parsed.sharedRoleCodes ?? []),
        createdBy: context.user.id,
      },
    }),
  );
  await recordReportingAudit(prisma, {
    context,
    action: REPORTING_AUDIT_ACTIONS.definitionCreated,
    entityType: 'ReportingSavedReport',
    entityId: row.id,
    details: { name: row.nameEn, dataSource: row.dataSource, category: row.category },
  });
  return viewSaved(row);
}

export async function updateSavedReport(context: AuthContext, id: string, input: unknown) {
  assertPermission(context, 'reporting.definitions.save');
  const existing = await getSavedRow(context, id);
  if (
    existing.ownerUserId !== context.user.id &&
    !context.permissions.has('reporting.definitions.save')
  ) {
    throw reportingError(403, 'forbidden', 'You cannot edit this saved report');
  }
  const parsed = savedReportSchema.partial().parse(input);
  const dataSource = parsed.dataSource ?? existing.dataSource;
  const source = getCustomDataSource(dataSource);
  if (!source)
    throw reportingError(400, 'invalid_data_source', 'The selected data source is not available');
  if (!context.permissions.has(source.permission))
    throw reportingError(403, 'forbidden', 'You cannot use this data source');
  const columns = parsed.columns ?? parseJsonArray(existing.columnsJson);
  const category = parsed.category ?? existing.category;
  if (source.category !== category)
    throw reportingError(400, 'category_mismatch', 'The category does not match the data source');
  const allowed = new Set(source.fields.map((field) => field.key));
  if (columns.some((column) => !allowed.has(column)))
    throw reportingError(400, 'invalid_column', 'A selected column is not permitted');
  if (
    (parsed.groupBy ?? existing.groupBy) &&
    !allowed.has(parsed.groupBy ?? existing.groupBy ?? '')
  ) {
    throw reportingError(400, 'invalid_group', 'The grouping field is not permitted');
  }
  const row = await withSqliteRetry(() =>
    prisma.reportingSavedReport.update({
      where: { id: existing.id },
      data: {
        nameEn: parsed.nameEn,
        nameAr: parsed.nameAr,
        descriptionEn: parsed.descriptionEn,
        descriptionAr: parsed.descriptionAr,
        category: parsed.category,
        dataSource: parsed.dataSource,
        columnsJson: parsed.columns ? JSON.stringify(parsed.columns) : undefined,
        filtersJson: parsed.filters ? JSON.stringify(parsed.filters) : undefined,
        groupBy: parsed.groupBy,
        aggregationsJson: parsed.aggregations ? JSON.stringify(parsed.aggregations) : undefined,
        sortBy: parsed.sortBy,
        sortDirection: parsed.sortDirection,
        isShared: parsed.isShared,
        sharedRoleCodesJson: parsed.sharedRoleCodes
          ? JSON.stringify(parsed.sharedRoleCodes)
          : undefined,
        updatedBy: context.user.id,
      },
    }),
  );
  await recordReportingAudit(prisma, {
    context,
    action: REPORTING_AUDIT_ACTIONS.definitionUpdated,
    entityType: 'ReportingSavedReport',
    entityId: row.id,
    details: { name: row.nameEn, fields: Object.keys(parsed) },
  });
  return viewSaved(row);
}

export async function archiveSavedReport(context: AuthContext, id: string) {
  assertPermission(context, 'reporting.definitions.save');
  const existing = await getSavedRow(context, id);
  if (existing.ownerUserId !== context.user.id)
    throw reportingError(403, 'forbidden', 'Only the owner can archive this report');
  await withSqliteRetry(() =>
    prisma.reportingSavedReport.update({
      where: { id: existing.id },
      data: { isActive: false, updatedBy: context.user.id },
    }),
  );
  await recordReportingAudit(prisma, {
    context,
    action: REPORTING_AUDIT_ACTIONS.definitionUpdated,
    entityType: 'ReportingSavedReport',
    entityId: id,
    details: { archived: true },
  });
}

export async function runSavedReport(
  context: AuthContext,
  id: string,
  input: { branchId?: string; from?: string; to?: string; page?: number; pageSize?: number },
): Promise<ReportResult> {
  const row = await getSavedRow(context, id);
  const source = getCustomDataSource(row.dataSource);
  if (!source)
    throw reportingError(
      400,
      'invalid_data_source',
      'The saved report data source is no longer available',
    );
  const scope = await resolveScope(context, { ...input, defaultRangeDays: 30 });
  const aggregations = viewSaved(row).aggregations.map((item) => ({
    field: item.field,
    operation: item.operation as 'COUNT' | 'SUM' | 'AVG' | 'MIN' | 'MAX',
  }));
  const result = await runCustomReport(context, scope, {
    dataSource: row.dataSource,
    columns: parseJsonArray(row.columnsJson),
    filters: parseJsonObject(row.filtersJson) as Record<string, string | number | boolean | null>,
    groupBy: row.groupBy ?? undefined,
    aggregations,
    sortBy: row.sortBy ?? undefined,
    sortDirection: row.sortDirection === 'desc' ? 'desc' : 'asc',
    page: input.page,
    pageSize: input.pageSize,
  });
  await recordReportingAudit(prisma, {
    context,
    branchId: scope.branchId,
    action: REPORTING_AUDIT_ACTIONS.reportViewed,
    entityType: 'ReportingSavedReport',
    entityId: row.id,
    details: { scope: scopePayload(scope) },
  });
  return result;
}

export async function getReportingPreferences(context: AuthContext) {
  const row = await withSqliteRetry(() =>
    prisma.reportingDashboardPreference.findUnique({
      where: {
        organizationId_userId: {
          organizationId: context.user.organizationId,
          userId: context.user.id,
        },
      },
    }),
  );
  if (!row) {
    return {
      visibleKpis: [],
      widgetOrder: [],
      defaultBranchId: context.user.defaultBranchId,
      defaultRangeDays: 30,
    };
  }
  return {
    visibleKpis: parseJsonArray(row.visibleKpisJson),
    widgetOrder: parseJsonArray(row.widgetOrderJson),
    defaultBranchId: row.defaultBranchId,
    defaultRangeDays: row.defaultRangeDays,
  };
}

export async function saveReportingPreferences(
  context: AuthContext,
  input: {
    visibleKpis?: string[];
    widgetOrder?: string[];
    defaultBranchId?: string | null;
    defaultRangeDays?: number;
  },
) {
  assertPermission(context, REPORTING_PERMISSIONS.dashboardView);
  if (input.defaultBranchId) {
    const branchIds = await accessibleBranchIds(context);
    if (!branchIds.includes(input.defaultBranchId))
      throw reportingError(403, 'branch_forbidden', 'You cannot select this branch');
  }
  const row = await withSqliteRetry(() =>
    prisma.reportingDashboardPreference.upsert({
      where: {
        organizationId_userId: {
          organizationId: context.user.organizationId,
          userId: context.user.id,
        },
      },
      create: {
        organizationId: context.user.organizationId,
        userId: context.user.id,
        visibleKpisJson: JSON.stringify(input.visibleKpis ?? []),
        widgetOrderJson: JSON.stringify(input.widgetOrder ?? []),
        defaultBranchId: input.defaultBranchId ?? null,
        defaultRangeDays: input.defaultRangeDays ?? 30,
      },
      update: {
        visibleKpisJson: input.visibleKpis ? JSON.stringify(input.visibleKpis) : undefined,
        widgetOrderJson: input.widgetOrder ? JSON.stringify(input.widgetOrder) : undefined,
        defaultBranchId: input.defaultBranchId === undefined ? undefined : input.defaultBranchId,
        defaultRangeDays: input.defaultRangeDays,
      },
    }),
  );
  await recordReportingAudit(prisma, {
    context,
    action: REPORTING_AUDIT_ACTIONS.preferenceUpdated,
    entityType: 'ReportingDashboardPreference',
    entityId: row.id,
    details: { keys: Object.keys(input) },
  });
  return getReportingPreferences(context);
}

export async function listRuns(
  context: AuthContext,
  input: { status?: string; reportKey?: string; page?: number; pageSize?: number },
) {
  if (!canViewAnyReport(context)) throw reportingError(403, 'forbidden', 'You cannot view reports');
  const page = input.page ?? 1;
  const pageSize = Math.min(input.pageSize ?? 25, 100);
  const branchIds = await accessibleBranchIds(context);
  const where = {
    organizationId: context.user.organizationId,
    ...(input.status ? { status: input.status } : {}),
    ...(input.reportKey ? { reportKey: input.reportKey } : {}),
    ...(context.user.allBranches
      ? {}
      : {
          OR: [{ branchId: { in: branchIds } }, { branchId: null, generatedBy: context.user.id }],
        }),
  };
  const [items, total] = await Promise.all([
    withSqliteRetry(() =>
      prisma.reportingRun.findMany({
        where,
        orderBy: { startedAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          reportKey: true,
          reportNameEn: true,
          reportNameAr: true,
          format: true,
          status: true,
          rowCount: true,
          fileName: true,
          errorMessage: true,
          startedAt: true,
          completedAt: true,
        },
      }),
    ),
    withSqliteRetry(() => prisma.reportingRun.count({ where })),
  ]);
  return { items, total, page, pageSize };
}

export async function getReportingAudit(context: AuthContext) {
  assertPermission(context, REPORTING_PERMISSIONS.auditView);
  const branchIds = await accessibleBranchIds(context);
  const rows = await withSqliteRetry(() =>
    prisma.auditLog.findMany({
      where: {
        organizationId: context.user.organizationId,
        action: { startsWith: 'reporting.' },
        ...(context.user.allBranches ? {} : { branchId: { in: branchIds } }),
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    }),
  );
  return rows;
}
