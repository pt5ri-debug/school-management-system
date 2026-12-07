import { NextResponse } from 'next/server';
import { changeVehicleStatus } from '@/lib/transportation/fleet';
import { vehicleStatusSchema } from '@/lib/transportation/schemas';
import { TRANSPORTATION_PERMISSIONS } from '@/lib/transportation/constants';
import { requireAnyPermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';
import { uuidSchema } from '@sms/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, routeContext: RouteContext): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requireAnyPermission(request, [
      TRANSPORTATION_PERMISSIONS.vehiclesManage,
    ]);
    assertCsrf(request, context);
    const { id } = await routeContext.params;
    const input = vehicleStatusSchema.parse(await readJson(request));
    return NextResponse.json(
      { vehicle: await changeVehicleStatus(context, uuidSchema.parse(id), input) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
