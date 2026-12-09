import { NextResponse } from 'next/server';
import { exportOwnerOversightCsv } from '@/lib/owner/oversight';
import { ownerOversightQuerySchema } from '@/lib/owner/schemas';
import { OWNER_PERMISSIONS } from '@/lib/owner/constants';
import { parseQuery } from '@/lib/finance/http';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, OWNER_PERMISSIONS.reportExport);
    const query = parseQuery(ownerOversightQuerySchema, request);
    const csv = await exportOwnerOversightCsv(context, query.fiscalYear);
    return new NextResponse(csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="owner-oversight.csv"',
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}
