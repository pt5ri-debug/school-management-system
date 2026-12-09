import { NextResponse } from 'next/server';
import { z } from 'zod';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';
import { requireAnyPermission } from '@/lib/security/authorization';
import type { AuthContext } from '@/lib/security/session';
import { REPORTING_ADMIN_PERMISSIONS, REPORTING_PERMISSIONS } from '@/lib/reporting/constants';
import {
  customReportSchema,
  dashboardPreferenceSchema,
  dataQualityQuerySchema,
  exportSchema,
  reportRunSchema,
  runQuerySchema,
  savedReportRunSchema,
  scheduleSchema,
  scheduleUpdateSchema,
} from '@/lib/reporting/schemas';
import {
  archiveSavedReport,
  createSavedReport,
  getReportingAudit,
  getReportingPreferences,
  getReportOptions,
  listCatalog,
  listCustomSources,
  listRuns,
  listSavedReports,
  runCustom,
  runReport,
  runSavedReport,
  saveReportingPreferences,
  updateSavedReport,
} from '@/lib/reporting/reports';
import { createReportExport, downloadReportRun } from '@/lib/reporting/export';
import { getExecutiveDashboard } from '@/lib/reporting/executive';
import { getDataQualityReport } from '@/lib/reporting/quality';
import {
  createSchedule,
  deactivateSchedule,
  dispatchDueSchedules,
  listSchedules,
  updateSchedule,
} from '@/lib/reporting/schedules';
import { reportingError, resolveScope } from '@/lib/reporting/shared';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ path: string[] }> };

async function authContext(request: Request): Promise<AuthContext> {
  return requireAnyPermission(request, [...REPORTING_ADMIN_PERMISSIONS]);
}

function ok(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

function queryObject(request: Request): Record<string, string> {
  return Object.fromEntries(new URL(request.url).searchParams.entries());
}

function query<T extends z.ZodType>(schema: T, request: Request): z.infer<T> {
  return schema.parse(queryObject(request));
}

function reportQueryFromRequest(request: Request, reportKey: string) {
  const params = new URL(request.url).searchParams;
  const filters: Record<string, string> = {};
  for (const key of ['studentId', 'departmentId']) {
    const value = params.get(key);
    if (value) filters[key] = value;
  }
  return reportRunSchema.parse({
    reportKey,
    ...scopeInput(request),
    page: params.get('page') ?? undefined,
    pageSize: params.get('pageSize') ?? undefined,
    filters,
  });
}

function scopeInput(request: Request) {
  const params = new URL(request.url).searchParams;
  return {
    branchId: params.get('branchId') ?? undefined,
    from: params.get('from') ?? undefined,
    to: params.get('to') ?? undefined,
    academicYearId: params.get('academicYearId') ?? undefined,
    termId: params.get('termId') ?? undefined,
  };
}

export async function GET(request: Request, routeContext: RouteContext): Promise<Response> {
  try {
    const context = await authContext(request);
    const segments = (await routeContext.params).path ?? [];
    const key = segments.join('/');
    const url = new URL(request.url);
    if (key === 'overview') {
      if (!context.permissions.has(REPORTING_PERMISSIONS.dashboardView)) {
        throw reportingError(403, 'forbidden', 'You cannot view the executive dashboard');
      }
      const scope = await resolveScope(context, scopeInput(request));
      const preferences = await getReportingPreferences(context);
      return ok(
        await getExecutiveDashboard(
          context,
          scope,
          preferences.visibleKpis,
          preferences.widgetOrder,
        ),
      );
    }
    if (key === 'catalog') {
      return ok({ catalog: listCatalog(context), customSources: listCustomSources(context) });
    }
    if (key === 'options') {
      return ok(await getReportOptions(context));
    }
    if (key === 'definitions') {
      return ok({ items: await listSavedReports(context) });
    }
    if (segments[0] === 'definitions' && segments[1] && segments.length === 2) {
      const items = await listSavedReports(context);
      const found = items.find((item) => item.id === segments[1]);
      if (!found) throw reportingError(404, 'definition_not_found', 'Saved report was not found');
      return ok(found);
    }
    if (key === 'schedules') {
      return ok({ items: await listSchedules(context) });
    }
    if (key === 'runs') {
      return ok(await listRuns(context, query(runQuerySchema, request)));
    }
    if (segments[0] === 'runs' && segments[1] && segments[2] === 'download') {
      const file = await downloadReportRun(context, segments[1]);
      return new Response(new Uint8Array(file.bytes), {
        headers: {
          'Cache-Control': 'no-store',
          'Content-Type': file.mimeType,
          'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
        },
      });
    }
    if (key === 'preferences') {
      return ok(await getReportingPreferences(context));
    }
    if (key === 'data-quality') {
      if (!context.permissions.has(REPORTING_PERMISSIONS.dataQualityView)) {
        throw reportingError(403, 'forbidden', 'You cannot view data-quality reports');
      }
      const scope = await resolveScope(context, query(dataQualityQuerySchema, request));
      return ok(await getDataQualityReport(context, scope));
    }
    if (key === 'audit') {
      return ok({ items: await getReportingAudit(context) });
    }
    if (key === 'reports') {
      const reportKey = url.searchParams.get('key');
      if (!reportKey) throw reportingError(400, 'report_required', 'A report key is required');
      return ok(await runReport(context, reportQueryFromRequest(request, reportKey)));
    }
    if (segments[0] === 'reports' && segments[1]) {
      return ok(await runReport(context, reportQueryFromRequest(request, segments[1])));
    }
    return ok({ error: 'not_found', message: 'Route not found' }, 404);
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request, routeContext: RouteContext): Promise<Response> {
  try {
    assertSameOrigin(request);
    const context = await authContext(request);
    assertCsrf(request, context);
    const segments = (await routeContext.params).path ?? [];
    const key = segments.join('/');
    if (key === 'reports/run') {
      const input = reportRunSchema.parse(await readJson(request));
      return ok(await runReport(context, input));
    }
    if (key === 'reports/custom') {
      const input = customReportSchema.parse(await readJson(request));
      return ok(await runCustom(context, input));
    }
    if (key === 'definitions') {
      return ok(await createSavedReport(context, await readJson(request)), 201);
    }
    if (segments[0] === 'definitions' && segments[1] && segments[2] === 'archive') {
      await archiveSavedReport(context, segments[1]);
      return ok({ archived: true });
    }
    if (segments[0] === 'definitions' && segments[1] && segments[2] === 'run') {
      const input = savedReportRunSchema.parse(await readJson(request));
      return ok(await runSavedReport(context, segments[1], input));
    }
    if (segments[0] === 'definitions' && segments[1]) {
      return ok(await updateSavedReport(context, segments[1], await readJson(request)));
    }
    if (key === 'preferences') {
      const input = dashboardPreferenceSchema.parse(await readJson(request));
      return ok(await saveReportingPreferences(context, input));
    }
    if (key === 'schedules') {
      const input = scheduleSchema.parse(await readJson(request));
      return ok(await createSchedule(context, input), 201);
    }
    if (key === 'schedules/dispatch-due') {
      return ok(await dispatchDueSchedules(context));
    }
    if (segments[0] === 'schedules' && segments[1] && segments[2] === 'deactivate') {
      return ok(await deactivateSchedule(context, segments[1]));
    }
    if (segments[0] === 'schedules' && segments[1]) {
      const input = scheduleUpdateSchema.parse(await readJson(request));
      return ok(await updateSchedule(context, segments[1], input));
    }
    if (key === 'exports') {
      const input = exportSchema.parse(await readJson(request));
      return ok(await createReportExport(context, input), 201);
    }
    return ok({ error: 'not_found', message: 'Route not found' }, 404);
  } catch (error) {
    return jsonError(error);
  }
}
