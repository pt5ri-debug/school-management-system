import { NextResponse } from 'next/server';
import { jsonError } from '@/lib/security/errors';
import { requirePermission } from '@/lib/security/authorization';
import { HR_PERMISSIONS } from '@/lib/hr/constants';
import { hrReportQuerySchema } from '@/lib/hr/schemas';
import { generateHrReport, recordReportExport, reportToCsv } from '@/lib/hr/reports';
import { csvResponse, queryObject } from '@/lib/hr/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  try {
    const query = hrReportQuerySchema.parse(queryObject(request));
    const context = await requirePermission(request, HR_PERMISSIONS.reportView);
    if (query.format === 'csv') {
      await requirePermission(request, HR_PERMISSIONS.reportExport);
    }
    const result = await generateHrReport(context, query);
    if (query.format === 'csv') {
      await recordReportExport(context, query.report, 'csv');
      return csvResponse(reportToCsv(result), `hr-${query.report.toLowerCase()}.csv`);
    }
    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return jsonError(error);
  }
}
