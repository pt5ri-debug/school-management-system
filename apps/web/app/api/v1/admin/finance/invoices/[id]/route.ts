import { NextResponse } from 'next/server';
import { cancelInvoice, getInvoice, issueInvoice } from '@/lib/finance/invoices';
import { invoiceActionSchema } from '@/lib/finance/schemas';
import { requireAnyPermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    const auth = await requireAnyPermission(request, [
      'finance.invoice.view',
      'finance.dashboard.view',
    ]);
    const { id } = await context.params;
    return NextResponse.json(
      { invoice: await getInvoice(auth, id) },
      {
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const auth = await requireAnyPermission(request, [
      'finance.invoice.issue',
      'finance.invoice.cancel',
    ]);
    assertCsrf(request, auth);
    const input = invoiceActionSchema.parse(await readJson(request));
    const { id } = await context.params;
    if (input.action === 'ISSUE') {
      return NextResponse.json(
        { invoice: await issueInvoice(auth, id) },
        {
          headers: { 'Cache-Control': 'no-store' },
        },
      );
    }
    if (!input.reason) {
      return NextResponse.json(
        { error: 'reason_required', message: 'A cancellation reason is required' },
        { status: 400 },
      );
    }
    return NextResponse.json(
      { invoice: await cancelInvoice(auth, id, input.reason) },
      {
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  } catch (error) {
    return jsonError(error);
  }
}
