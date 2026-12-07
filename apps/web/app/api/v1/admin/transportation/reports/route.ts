import { NextResponse } from 'next/server';
import { getTransportationReport, toCsv } from '@/lib/transportation/reports';
import { reportQuerySchema } from '@/lib/transportation/schemas';
import { TRANSPORTATION_PERMISSIONS } from '@/lib/transportation/constants';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { csvResponse, queryObject } from '@/lib/transportation/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse | Response> {
  try {
    const params = queryObject(request);
    const format = params.format;
    delete params.format;
    const query = reportQuerySchema.parse(params);
    const context = await requirePermission(
      request,
      format === 'csv'
        ? TRANSPORTATION_PERMISSIONS.reportsExport
        : TRANSPORTATION_PERMISSIONS.reportsView,
    );
    const report = await getTransportationReport(context, query);
    if (format === 'csv') {
      return csvResponse(toCsv(report), `transportation-${report.report.toLowerCase()}.csv`);
    }
    return NextResponse.json({ report }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return jsonError(error);
  }
}
