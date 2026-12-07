import { NextResponse } from 'next/server';
import { actOnRefund } from '@/lib/finance/refunds';
import { refundActionSchema } from '@/lib/finance/schemas';
import { requireAnyPermission } from '@/lib/security/authorization';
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
    const auth = await requireAnyPermission(request, [
      'finance.refund.approve',
      'finance.refund.execute',
      'finance.refund.request',
    ]);
    assertCsrf(request, auth);
    const input = refundActionSchema.parse(await readJson(request));
    const { id } = await context.params;
    return NextResponse.json(
      { refund: await actOnRefund(auth, id, input.action, input.reason) },
      {
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  } catch (error) {
    return jsonError(error);
  }
}
