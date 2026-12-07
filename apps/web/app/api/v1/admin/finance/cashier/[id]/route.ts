import { NextResponse } from 'next/server';
import { closeCashierSession, reviewCashierSession } from '@/lib/finance/cashier';
import { cashierActionSchema } from '@/lib/finance/schemas';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const auth = await requirePermission(request, 'finance.cashier.manage');
    assertCsrf(request, auth);
    const input = cashierActionSchema.parse(await readJson(request));
    const { id } = await context.params;
    if (input.action === 'CLOSE') {
      if (input.countedCashMinor === undefined) {
        return NextResponse.json(
          { error: 'counted_cash_required', message: 'Counted cash is required' },
          { status: 400 },
        );
      }
      return NextResponse.json(
        {
          session: await closeCashierSession(auth, id, {
            countedCashMinor: input.countedCashMinor,
            notes: input.notes,
          }),
        },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }
    return NextResponse.json(
      { session: await reviewCashierSession(auth, id, input.notes) },
      {
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  } catch (error) {
    return jsonError(error);
  }
}
