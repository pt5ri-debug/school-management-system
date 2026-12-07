import { NextResponse } from 'next/server';
import { getFinanceReport, recordReportExport } from '@/lib/finance/reports';
import { reportQuerySchema } from '@/lib/finance/schemas';
import { csvResponse, parseQuery } from '@/lib/finance/http';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse | Response> {
  try {
    const context = await requirePermission(request, 'finance.report.export');
    const query = parseQuery(reportQuerySchema, request);
    const report = await getFinanceReport(context, query);
    await recordReportExport(context, query.type);
    if (!('rows' in report) || !Array.isArray(report.rows)) {
      return NextResponse.json(
        { error: 'report_not_tabular', message: 'This report cannot be exported as CSV' },
        { status: 400 },
      );
    }
    const rows = report.rows as Array<Record<string, unknown>>;
    const headers = rows.length > 0 ? Object.keys(rows[0] ?? {}) : ['result'];
    const csvRows = [
      headers,
      ...rows.map((row) =>
        headers.map((header) => {
          const value = row[header];
          if (value instanceof Date) return value.toISOString();
          if (value === null || value === undefined) return null;
          if (typeof value === 'object') return JSON.stringify(value);
          return value as string | number;
        }),
      ),
    ];
    return csvResponse(`finance-${query.type.toLowerCase()}.csv`, csvRows);
  } catch (error) {
    return jsonError(error);
  }
}
