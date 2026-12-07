import { NextResponse } from 'next/server';
import { getTransportationDashboard } from '@/lib/transportation/settings';
import { TRANSPORTATION_PERMISSIONS } from '@/lib/transportation/constants';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, TRANSPORTATION_PERMISSIONS.dashboardView);
    const url = new URL(request.url);
    return NextResponse.json(
      {
        dashboard: await getTransportationDashboard(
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
