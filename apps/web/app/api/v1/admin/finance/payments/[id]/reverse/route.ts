import { NextResponse } from 'next/server';
import { reversePayment } from '@/lib/finance/payments';
import { paymentReverseSchema } from '@/lib/finance/schemas';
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
    const auth = await requirePermission(request, 'finance.payment.reverse');
    assertCsrf(request, auth);
    const input = paymentReverseSchema.parse(await readJson(request));
    const { id } = await context.params;
    return NextResponse.json(
      { payment: await reversePayment(auth, id, input.reason) },
      {
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  } catch (error) {
    return jsonError(error);
  }
}
