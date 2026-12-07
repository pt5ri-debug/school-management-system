import { NextResponse } from 'next/server';
import { listRefunds, requestRefund } from '@/lib/finance/refunds';
import { financeListQuerySchema, refundSchema } from '@/lib/finance/schemas';
import { parseQuery } from '@/lib/finance/http';
import { requireAnyPermission, requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requireAnyPermission(request, [
      'finance.refund.view',
      'finance.dashboard.view',
    ]);
    return NextResponse.json(
      await listRefunds(context, parseQuery(financeListQuerySchema, request)),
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
    const context = await requirePermission(request, 'finance.refund.request');
    assertCsrf(request, context);
    const input = refundSchema.parse(await readJson(request));
    return NextResponse.json(
      { refund: await requestRefund(context, input) },
      {
        status: 201,
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  } catch (error) {
    return jsonError(error);
  }
}
