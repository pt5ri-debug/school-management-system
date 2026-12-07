import { NextResponse } from 'next/server';
import { createCharge, listCharges } from '@/lib/transportation/fees';
import { chargeSchema } from '@/lib/transportation/schemas';
import { TRANSPORTATION_PERMISSIONS } from '@/lib/transportation/constants';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, TRANSPORTATION_PERMISSIONS.financeManage);
    const url = new URL(request.url);
    return NextResponse.json(
      {
        charges: await listCharges(context, {
          branchId: url.searchParams.get('branchId') ?? undefined,
          status: url.searchParams.get('status') ?? undefined,
          subscriptionId: url.searchParams.get('subscriptionId') ?? undefined,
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
    const context = await requirePermission(request, TRANSPORTATION_PERMISSIONS.financeManage);
    assertCsrf(request, context);
    const input = chargeSchema.parse(await readJson(request));
    return NextResponse.json(
      { charge: await createCharge(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
