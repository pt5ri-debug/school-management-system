import { NextResponse } from 'next/server';
import { reportToCsv, runLibraryReport } from '@/lib/library/reports';
import { reportQuerySchema } from '@/lib/library/schemas';
import { LIBRARY_PERMISSIONS } from '@/lib/library/constants';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, LIBRARY_PERMISSIONS.reportsExport);
    const url = new URL(request.url);
    const query = reportQuerySchema.parse(Object.fromEntries(url.searchParams));
    const report = await runLibraryReport(context, { ...query, pageSize: 200 });
    const csv = reportToCsv(report);
    return new NextResponse(csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="library-${query.type.toLowerCase()}.csv"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}
