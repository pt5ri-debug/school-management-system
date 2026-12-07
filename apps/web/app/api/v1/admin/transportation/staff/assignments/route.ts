import { NextResponse } from 'next/server';
import { listStaffAssignments, assignStaffToVehicle } from '@/lib/transportation/staff';
import { staffVehicleAssignmentSchema } from '@/lib/transportation/schemas';
import { TRANSPORTATION_PERMISSIONS } from '@/lib/transportation/constants';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, TRANSPORTATION_PERMISSIONS.staffView);
    const url = new URL(request.url);
    return NextResponse.json(
      {
        assignments: await listStaffAssignments(context, {
          branchId: url.searchParams.get('branchId') ?? undefined,
          staffId: url.searchParams.get('staffId') ?? undefined,
          vehicleId: url.searchParams.get('vehicleId') ?? undefined,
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
    const context = await requirePermission(request, TRANSPORTATION_PERMISSIONS.staffManage);
    assertCsrf(request, context);
    const input = staffVehicleAssignmentSchema.parse(await readJson(request));
    return NextResponse.json(
      { assignment: await assignStaffToVehicle(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
