import { NextResponse } from 'next/server';
import { getTripReconciliation } from '@/lib/transportation/trips';
import { TRANSPORTATION_PERMISSIONS } from '@/lib/transportation/constants';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { uuidSchema } from '@sms/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, routeContext: RouteContext): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, TRANSPORTATION_PERMISSIONS.tripsView);
    const { id } = await routeContext.params;
    return NextResponse.json(
      { reconciliation: await getTripReconciliation(context, uuidSchema.parse(id)) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
