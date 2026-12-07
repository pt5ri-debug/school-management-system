import { NextResponse } from 'next/server';
import { replaceRouteStops } from '@/lib/transportation/routes';
import { stopsReplaceSchema } from '@/lib/transportation/schemas';
import { TRANSPORTATION_PERMISSIONS } from '@/lib/transportation/constants';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';
import { uuidSchema } from '@sms/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type RouteContext = { params: Promise<{ id: string }> };

export async function PUT(request: Request, routeContext: RouteContext): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, TRANSPORTATION_PERMISSIONS.routesManage);
    assertCsrf(request, context);
    const { id } = await routeContext.params;
    const input = stopsReplaceSchema.parse({
      ...((await readJson(request)) as object),
      routeId: uuidSchema.parse(id),
    });
    return NextResponse.json(
      { stops: await replaceRouteStops(context, input) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
