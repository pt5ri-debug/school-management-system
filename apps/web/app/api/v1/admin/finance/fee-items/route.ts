import { NextResponse } from 'next/server';
import { createFeeItem, listFeeItems, updateFeeItem } from '@/lib/finance/catalog';
import { feeItemSchema, feeItemUpdateSchema } from '@/lib/finance/schemas';
import { requireAnyPermission, requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requireAnyPermission(request, [
      'finance.fee_item.manage',
      'finance.fee_structure.manage',
      'finance.dashboard.view',
    ]);
    return NextResponse.json(
      { items: await listFeeItems(context) },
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
    const context = await requirePermission(request, 'finance.fee_item.manage');
    assertCsrf(request, context);
    const input = feeItemSchema.parse(await readJson(request));
    return NextResponse.json(
      { item: await createFeeItem(context, input) },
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
    const context = await requirePermission(request, 'finance.fee_item.manage');
    assertCsrf(request, context);
    const input = feeItemUpdateSchema.parse(await readJson(request));
    return NextResponse.json(
      { item: await updateFeeItem(context, input) },
      {
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  } catch (error) {
    return jsonError(error);
  }
}
