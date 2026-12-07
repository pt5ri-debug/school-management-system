import { NextResponse } from 'next/server';
import { listAdjustments, requestAdjustment } from '@/lib/finance/adjustments';
import { adjustmentSchema, financeListQuerySchema } from '@/lib/finance/schemas';
import { parseQuery } from '@/lib/finance/http';
import { requireAnyPermission, requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requireAnyPermission(request, [
      'finance.adjustment.view',
      'finance.dashboard.view',
    ]);
    return NextResponse.json(
      await listAdjustments(context, parseQuery(financeListQuerySchema, request)),
      {
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'finance.adjustment.request');
    assertCsrf(request, context);
    const input = adjustmentSchema.parse(await readJson(request));
    return NextResponse.json(
      { adjustment: await requestAdjustment(context, input) },
      {
        status: 201,
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  } catch (error) {
    return jsonError(error);
  }
}
