import { NextResponse } from 'next/server';
import { runLibraryReport } from '@/lib/library/reports';
import { reportQuerySchema } from '@/lib/library/schemas';
import { LIBRARY_PERMISSIONS } from '@/lib/library/constants';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, LIBRARY_PERMISSIONS.reportsView);
    const url = new URL(request.url);
    const query = reportQuerySchema.parse(Object.fromEntries(url.searchParams));
    return NextResponse.json(
      { report: await runLibraryReport(context, query) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
