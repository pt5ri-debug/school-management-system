import { NextResponse } from 'next/server';
import { listTransportationStaff, createTransportationStaff } from '@/lib/transportation/staff';
import { staffSchema } from '@/lib/transportation/schemas';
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
        staff: await listTransportationStaff(context, {
          branchId: url.searchParams.get('branchId') ?? undefined,
          staffType: url.searchParams.get('staffType') ?? undefined,
          search: url.searchParams.get('search') ?? undefined,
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
    const input = staffSchema.parse(await readJson(request));
    return NextResponse.json(
      { staff: await createTransportationStaff(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
