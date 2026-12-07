import { NextResponse } from 'next/server';
import { createReservation, listReservations } from '@/lib/library/reservations';
import { libraryListQuerySchema, reservationSchema } from '@/lib/library/schemas';
import { LIBRARY_PERMISSIONS } from '@/lib/library/constants';
import { requireAnyPermission, requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requireAnyPermission(request, [
      LIBRARY_PERMISSIONS.reservationsView,
      LIBRARY_PERMISSIONS.dashboardView,
    ]);
    const url = new URL(request.url);
    const query = libraryListQuerySchema.parse(Object.fromEntries(url.searchParams));
    return NextResponse.json(
      { reservations: await listReservations(context, query) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, LIBRARY_PERMISSIONS.reservationsManage);
    assertCsrf(request, context);
    const input = reservationSchema.parse(await readJson(request));
    return NextResponse.json(
      { reservation: await createReservation(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
