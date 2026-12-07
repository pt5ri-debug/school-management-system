import { NextResponse } from 'next/server';
import { getIncident, updateIncident } from '@/lib/transportation/incidents';
import { incidentUpdateSchema } from '@/lib/transportation/schemas';
import { TRANSPORTATION_PERMISSIONS } from '@/lib/transportation/constants';
import { requireAnyPermission, requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';
import { uuidSchema } from '@sms/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, routeContext: RouteContext): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, TRANSPORTATION_PERMISSIONS.incidentsView);
    const { id } = await routeContext.params;
    return NextResponse.json(
      { incident: await getIncident(context, uuidSchema.parse(id)) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request, routeContext: RouteContext): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requireAnyPermission(request, [
      TRANSPORTATION_PERMISSIONS.incidentsManage,
      TRANSPORTATION_PERMISSIONS.incidentsReview,
    ]);
    assertCsrf(request, context);
    const { id } = await routeContext.params;
    const input = incidentUpdateSchema.parse(await readJson(request));
    return NextResponse.json(
      { incident: await updateIncident(context, uuidSchema.parse(id), input) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
