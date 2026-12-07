import { NextResponse } from 'next/server';
import { actOnDiscount } from '@/lib/finance/discounts';
import { discountActionSchema } from '@/lib/finance/schemas';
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
    const auth = await requirePermission(request, 'finance.discount.approve');
    assertCsrf(request, auth);
    const input = discountActionSchema.parse(await readJson(request));
    const { id } = await context.params;
    return NextResponse.json(
      { discount: await actOnDiscount(auth, id, input.action, input.reason) },
      {
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  } catch (error) {
    return jsonError(error);
  }
}
