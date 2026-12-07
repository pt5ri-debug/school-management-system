import { NextResponse } from 'next/server';
import { listLoans } from '@/lib/library/circulation';
import { libraryListQuerySchema } from '@/lib/library/schemas';
import { LIBRARY_PERMISSIONS } from '@/lib/library/constants';
import { requireAnyPermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requireAnyPermission(request, [
      LIBRARY_PERMISSIONS.loansView,
      LIBRARY_PERMISSIONS.dashboardView,
    ]);
    const url = new URL(request.url);
    const query = libraryListQuerySchema.parse(Object.fromEntries(url.searchParams));
    return NextResponse.json(
      { loans: await listLoans(context, { ...query, overdueOnly: true }) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
