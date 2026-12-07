import { NextResponse } from 'next/server';
import { getTransportationStaff, updateTransportationStaff } from '@/lib/transportation/staff';
import { staffUpdateSchema } from '@/lib/transportation/schemas';
import { TRANSPORTATION_PERMISSIONS } from '@/lib/transportation/constants';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';
import { uuidSchema } from '@sms/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, routeContext: RouteContext): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, TRANSPORTATION_PERMISSIONS.staffView);
    const { id } = await routeContext.params;
    return NextResponse.json(
      { staff: await getTransportationStaff(context, uuidSchema.parse(id)) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request, routeContext: RouteContext): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, TRANSPORTATION_PERMISSIONS.staffManage);
    assertCsrf(request, context);
    const { id } = await routeContext.params;
    const input = staffUpdateSchema.parse({
      ...((await readJson(request)) as object),
      id: uuidSchema.parse(id),
    });
    return NextResponse.json(
      { staff: await updateTransportationStaff(context, input) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
