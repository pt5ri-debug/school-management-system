import { NextResponse } from 'next/server';
import { getLibraryDashboard } from '@/lib/library/settings';
import { LIBRARY_PERMISSIONS } from '@/lib/library/constants';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, LIBRARY_PERMISSIONS.dashboardView);
    const url = new URL(request.url);
    return NextResponse.json(
      {
        dashboard: await getLibraryDashboard(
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
