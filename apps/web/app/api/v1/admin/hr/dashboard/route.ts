import { NextResponse } from 'next/server';
import { jsonError } from '@/lib/security/errors';
import { requirePermission } from '@/lib/security/authorization';
import { HR_PERMISSIONS } from '@/lib/hr/constants';
import { getHrDashboard } from '@/lib/hr/settings';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, HR_PERMISSIONS.dashboardView);
    const url = new URL(request.url);
    return NextResponse.json(
      { dashboard: await getHrDashboard(context, url.searchParams.get('branchId') ?? undefined) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
