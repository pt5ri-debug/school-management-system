import { NextResponse } from 'next/server';
import { listRoutes, createRoute } from '@/lib/transportation/routes';
import { routeSchema } from '@/lib/transportation/schemas';
import { TRANSPORTATION_PERMISSIONS } from '@/lib/transportation/constants';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, TRANSPORTATION_PERMISSIONS.routesView);
    const url = new URL(request.url);
    return NextResponse.json(
      {
        routes: await listRoutes(context, {
          branchId: url.searchParams.get('branchId') ?? undefined,
          academicYearId: url.searchParams.get('academicYearId') ?? undefined,
          status: url.searchParams.get('status') ?? undefined,
        }),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, TRANSPORTATION_PERMISSIONS.routesManage);
    assertCsrf(request, context);
    const input = routeSchema.parse(await readJson(request));
    return NextResponse.json(
      { route: await createRoute(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
