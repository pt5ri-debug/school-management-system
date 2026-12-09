import { NextResponse } from 'next/server';
import { z } from 'zod';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';
import { requireAnyPermission } from '@/lib/security/authorization';
import type { AuthContext } from '@/lib/security/session';
import { MONITORING_ADMIN_PERMISSIONS } from '@/lib/monitoring/constants';
import type { AlertStatus } from '@/lib/monitoring/constants';
import {
  alertActionSchema,
  auditSearchSchema,
  errorSearchSchema,
  maintenanceDisableSchema,
  maintenanceEnableSchema,
  performanceQuerySchema,
} from '@/lib/monitoring/schemas';
import {
  getMonitoringDashboard,
  getHealthSnapshot,
  runApplicationHealthCheck,
} from '@/lib/monitoring/health';
import { getPerformanceMetrics } from '@/lib/monitoring/performance';
import {
  getErrorSummary,
  listApplicationErrors,
  pruneExpiredErrorLogs,
} from '@/lib/monitoring/errors';
import {
  exportMonitoringAudit,
  getAuditRetentionSummary,
  getSecurityEvents,
  listMonitoringAudit,
  verifyAuditIntegrity,
} from '@/lib/monitoring/audit';
import { getBackupHealth, verifyLatestBackup } from '@/lib/monitoring/backups';
import { getDatabaseHealth, runDatabaseIntegrityCheck } from '@/lib/monitoring/database';
import { getStorageHealth, runStorageIntegrityCheck } from '@/lib/monitoring/storage';
import {
  acknowledgeAlert,
  changeAlertStatus,
  getAlertSummary,
  listAlerts,
} from '@/lib/monitoring/alerts';
import {
  disableMaintenance,
  enableMaintenance,
  getMaintenanceState,
  listMaintenanceHistory,
} from '@/lib/monitoring/maintenance';
import { buildDiagnosticPackage, exportDiagnosticPackage } from '@/lib/monitoring/diagnostics';
import {
  readMonitoringConfiguration,
  updateMonitoringConfiguration,
} from '@/lib/monitoring/configuration';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ path: string[] }> };

function ok(data: unknown, status = 200): NextResponse {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

async function authContext(request: Request): Promise<AuthContext> {
  return requireAnyPermission(request, MONITORING_ADMIN_PERMISSIONS);
}

function queryObject(request: Request): Record<string, string> {
  return Object.fromEntries(new URL(request.url).searchParams);
}

function attachment(data: unknown, filename: string): Response {
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export async function GET(request: Request, routeContext: RouteContext): Promise<Response> {
  try {
    const auth = await authContext(request);
    const { path } = await routeContext.params;
    const segments = path ?? [];
    const key = segments.join('/');
    const query = queryObject(request);

    if (key === 'dashboard') return ok(await getMonitoringDashboard(auth));
    if (key === 'health') return ok(await getHealthSnapshot(auth));
    if (key === 'performance')
      return ok(await getPerformanceMetrics(auth, performanceQuerySchema.parse(query)));
    if (key === 'errors')
      return ok(await listApplicationErrors(auth, errorSearchSchema.parse(query)));
    if (key === 'errors/summary') return ok(await getErrorSummary(auth));
    if (key === 'security-events')
      return ok(await getSecurityEvents(auth, auditSearchSchema.parse(query)));
    if (key === 'audit-log')
      return ok(await listMonitoringAudit(auth, auditSearchSchema.parse(query)));
    if (key === 'audit-log/retention') return ok(await getAuditRetentionSummary(auth));
    if (key === 'backups') return ok(await getBackupHealth(auth));
    if (key === 'database') return ok(await getDatabaseHealth(auth));
    if (key === 'storage') return ok(await getStorageHealth(auth));
    if (key === 'alerts') return ok(await listAlerts(auth, query));
    if (key === 'alerts/summary') return ok(await getAlertSummary(auth));
    if (key === 'maintenance') return ok(await getMaintenanceState(auth));
    if (key === 'maintenance/history') return ok(await listMaintenanceHistory(auth));
    if (key === 'diagnostics') return ok(await buildDiagnosticPackage(auth));
    if (key === 'configuration') return ok(await readMonitoringConfiguration(auth));
    return ok({ error: 'not_found', message: 'Monitoring route was not found' }, 404);
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request, routeContext: RouteContext): Promise<Response> {
  try {
    assertSameOrigin(request);
    const auth = await authContext(request);
    assertCsrf(request, auth);
    const { path } = await routeContext.params;
    const segments = path ?? [];
    const key = segments.join('/');
    const body = await readJson(request);

    if (key === 'health/check') return ok(await runApplicationHealthCheck(auth));
    if (key === 'audit-log/integrity') return ok(await verifyAuditIntegrity(auth));
    if (key === 'audit-log/export') {
      const data = await exportMonitoringAudit(auth, auditSearchSchema.parse(body));
      return attachment(data, `audit-log-${new Date().toISOString().slice(0, 10)}.json`);
    }
    if (key === 'backups/verify') return ok(await verifyLatestBackup(auth));
    if (key === 'database/integrity-check') return ok(await runDatabaseIntegrityCheck(auth));
    if (key === 'storage/integrity-check') return ok(await runStorageIntegrityCheck(auth));
    if (key === 'errors/prune') return ok(await pruneExpiredErrorLogs(auth));
    if (key === 'diagnostics/export') {
      const data = await exportDiagnosticPackage(auth);
      return attachment(data, `diagnostics-${new Date().toISOString().slice(0, 10)}.json`);
    }
    if (key === 'configuration') return ok(await updateMonitoringConfiguration(auth, body));
    if (key === 'maintenance/enable') {
      const parsed = maintenanceEnableSchema.parse(body);
      return ok(await enableMaintenance(auth, parsed));
    }
    if (key === 'maintenance/disable') {
      const parsed = maintenanceDisableSchema.parse(body);
      return ok(await disableMaintenance(auth, parsed.reason));
    }
    if (segments[0] === 'alerts' && segments[1] && segments[2] === 'acknowledge') {
      return ok(await acknowledgeAlert(auth, segments[1]));
    }
    if (segments[0] === 'alerts' && segments[1] && segments[2] === 'status') {
      const parsed = alertActionSchema.parse(body);
      if (!parsed.status) {
        return ok({ error: 'validation_error', message: 'A target status is required' }, 400);
      }
      return ok(
        await changeAlertStatus(auth, segments[1], parsed.status as AlertStatus, parsed.resolution),
      );
    }
    return ok({ error: 'not_found', message: 'Monitoring route was not found' }, 404);
  } catch (error) {
    if (error instanceof z.ZodError) return jsonError(error);
    return jsonError(error);
  }
}
