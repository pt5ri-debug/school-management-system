import { NextResponse } from 'next/server';
import { getInventorySummary } from '@/lib/library/copies';
import { LIBRARY_PERMISSIONS } from '@/lib/library/constants';
import { requireAnyPermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requireAnyPermission(request, [
      LIBRARY_PERMISSIONS.copiesView,
      LIBRARY_PERMISSIONS.dashboardView,
    ]);
    const url = new URL(request.url);
    return NextResponse.json(
      {
        inventory: await getInventorySummary(
          context,
          url.searchParams.get('branchId') ?? undefined,
        ),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
