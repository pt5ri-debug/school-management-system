import { NextResponse } from 'next/server';
import {
  createPaymentMethod,
  listPaymentMethods,
  updatePaymentMethod,
} from '@/lib/finance/catalog';
import { paymentMethodSchema, paymentMethodUpdateSchema } from '@/lib/finance/schemas';
import { requireAnyPermission, requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requireAnyPermission(request, [
      'finance.payment_method.manage',
      'finance.payment.create',
      'finance.dashboard.view',
    ]);
    return NextResponse.json(
      { methods: await listPaymentMethods(context) },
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
    const context = await requirePermission(request, 'finance.payment_method.manage');
    assertCsrf(request, context);
    const input = paymentMethodSchema.parse(await readJson(request));
    return NextResponse.json(
      { method: await createPaymentMethod(context, input) },
      {
        status: 201,
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'finance.payment_method.manage');
    assertCsrf(request, context);
    const input = paymentMethodUpdateSchema.parse(await readJson(request));
    return NextResponse.json(
      { method: await updatePaymentMethod(context, input) },
      {
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  } catch (error) {
    return jsonError(error);
  }
}
