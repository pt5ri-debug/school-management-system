import { NextResponse } from 'next/server';
import { listMaintenance, createMaintenance } from '@/lib/transportation/fleet';
import { maintenanceSchema } from '@/lib/transportation/schemas';
import { TRANSPORTATION_PERMISSIONS } from '@/lib/transportation/constants';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, TRANSPORTATION_PERMISSIONS.maintenanceView);
    const url = new URL(request.url);
    return NextResponse.json(
      {
        maintenance: await listMaintenance(context, {
          branchId: url.searchParams.get('branchId') ?? undefined,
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
    const context = await requirePermission(request, TRANSPORTATION_PERMISSIONS.maintenanceManage);
    assertCsrf(request, context);
    const input = maintenanceSchema.parse(await readJson(request));
    return NextResponse.json(
      { maintenance: await createMaintenance(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
