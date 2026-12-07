import { NextResponse } from 'next/server';
import { listTrips, createTrip } from '@/lib/transportation/trips';
import { tripSchema } from '@/lib/transportation/schemas';
import { TRANSPORTATION_PERMISSIONS } from '@/lib/transportation/constants';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, TRANSPORTATION_PERMISSIONS.tripsView);
    const url = new URL(request.url);
    return NextResponse.json(
      {
        trips: await listTrips(context, {
          branchId: url.searchParams.get('branchId') ?? undefined,
          academicYearId: url.searchParams.get('academicYearId') ?? undefined,
          routeId: url.searchParams.get('routeId') ?? undefined,
          vehicleId: url.searchParams.get('vehicleId') ?? undefined,
          driverId: url.searchParams.get('driverId') ?? undefined,
          supervisorId: url.searchParams.get('supervisorId') ?? undefined,
          status: url.searchParams.get('status') ?? undefined,
          from: url.searchParams.get('from') ?? undefined,
          to: url.searchParams.get('to') ?? undefined,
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
    const context = await requirePermission(request, TRANSPORTATION_PERMISSIONS.tripsManage);
    assertCsrf(request, context);
    const input = tripSchema.parse(await readJson(request));
    return NextResponse.json(
      { trip: await createTrip(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
