import { NextResponse } from 'next/server';
import { getPayment } from '@/lib/finance/payments';
import { requireAnyPermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    const auth = await requireAnyPermission(request, [
      'finance.payment.view',
      'finance.dashboard.view',
    ]);
    const { id } = await context.params;
    return NextResponse.json(
      { payment: await getPayment(auth, id) },
      {
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  } catch (error) {
    return jsonError(error);
  }
}
