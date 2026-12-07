import { NextResponse } from 'next/server';
import { generateInvoices, listInvoices } from '@/lib/finance/invoices';
import { invoiceGenerateSchema, invoiceListQuerySchema } from '@/lib/finance/schemas';
import { parseQuery } from '@/lib/finance/http';
import { requireAnyPermission, requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requireAnyPermission(request, [
      'finance.invoice.view',
      'finance.dashboard.view',
    ]);
    return NextResponse.json(
      await listInvoices(context, parseQuery(invoiceListQuerySchema, request)),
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
    const context = await requirePermission(request, 'finance.invoice.generate');
    assertCsrf(request, context);
    const input = invoiceGenerateSchema.parse(await readJson(request));
    return NextResponse.json(
      { result: await generateInvoices(context, input) },
      {
        status: 201,
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  } catch (error) {
    return jsonError(error);
  }
}
