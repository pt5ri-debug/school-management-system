import { NextResponse } from 'next/server';
import { createFeeRule, listFeeRules } from '@/lib/transportation/fees';
import { feeRuleSchema } from '@/lib/transportation/schemas';
import { TRANSPORTATION_PERMISSIONS } from '@/lib/transportation/constants';
import { requireAnyPermission, requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requireAnyPermission(request, [
      TRANSPORTATION_PERMISSIONS.financeManage,
      TRANSPORTATION_PERMISSIONS.reportsView,
    ]);
    const url = new URL(request.url);
    return NextResponse.json(
      {
        rules: await listFeeRules(context, {
          branchId: url.searchParams.get('branchId') ?? undefined,
          academicYearId: url.searchParams.get('academicYearId') ?? undefined,
          routeId: url.searchParams.get('routeId') ?? undefined,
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
    const input = feeRuleSchema.parse(await readJson(request));
    return NextResponse.json(
      { rule: await createFeeRule(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
