import { NextResponse } from 'next/server';
import { cancelReservation, fulfillReservation, getReservation } from '@/lib/library/reservations';
import { reservationActionSchema } from '@/lib/library/schemas';
import { LIBRARY_PERMISSIONS } from '@/lib/library/constants';
import { requireAnyPermission, requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    const auth = await requireAnyPermission(request, [
      LIBRARY_PERMISSIONS.reservationsView,
      LIBRARY_PERMISSIONS.dashboardView,
    ]);
    const { id } = await context.params;
    return NextResponse.json(
      { reservation: await getReservation(auth, id) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const auth = await requirePermission(request, LIBRARY_PERMISSIONS.reservationsManage);
    assertCsrf(request, auth);
    const { id } = await context.params;
    const input = reservationActionSchema.parse(await readJson(request));
    if (input.action === 'FULFILL') {
      return NextResponse.json(
        { result: await fulfillReservation(auth, id) },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }
    return NextResponse.json(
      { result: await cancelReservation(auth, id, input.reason) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
