import { NextResponse } from 'next/server';
import { createFeeCategory, listFeeCategories, updateFeeCategory } from '@/lib/finance/catalog';
import { feeCategorySchema, feeCategoryUpdateSchema } from '@/lib/finance/schemas';
import { requireAnyPermission, requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requireAnyPermission(request, [
      'finance.fee_category.manage',
      'finance.dashboard.view',
    ]);
    return NextResponse.json(
      { categories: await listFeeCategories(context) },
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
    const context = await requirePermission(request, 'finance.fee_category.manage');
    assertCsrf(request, context);
    const input = feeCategorySchema.parse(await readJson(request));
    return NextResponse.json(
      { category: await createFeeCategory(context, input) },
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
    const context = await requirePermission(request, 'finance.fee_category.manage');
    assertCsrf(request, context);
    const input = feeCategoryUpdateSchema.parse(await readJson(request));
    return NextResponse.json(
      { category: await updateFeeCategory(context, input) },
      {
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  } catch (error) {
    return jsonError(error);
  }
}
