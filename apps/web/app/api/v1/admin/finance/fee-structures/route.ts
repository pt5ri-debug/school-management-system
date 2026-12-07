import { NextResponse } from 'next/server';
import {
  createFeeStructure,
  listFeeStructures,
  updateFeeStructure,
} from '@/lib/finance/fee-structures';
import {
  feeStructureListQuerySchema,
  feeStructureSchema,
  feeStructureUpdateSchema,
} from '@/lib/finance/schemas';
import { parseQuery } from '@/lib/finance/http';
import { requireAnyPermission, requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requireAnyPermission(request, [
      'finance.fee_structure.manage',
      'finance.dashboard.view',
    ]);
    const query = parseQuery(feeStructureListQuerySchema, request);
    return NextResponse.json(
      await listFeeStructures(context, {
        branchId: query.branchId,
        academicYearId: query.academicYearId,
        isActive: query.isActive === undefined ? undefined : query.isActive === 'true',
        page: query.page,
        pageSize: query.pageSize,
      }),
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'finance.fee_structure.manage');
    assertCsrf(request, context);
    const input = feeStructureSchema.parse(await readJson(request));
    return NextResponse.json(
      { feeStructure: await createFeeStructure(context, input) },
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
    const context = await requirePermission(request, 'finance.fee_structure.manage');
    assertCsrf(request, context);
    const input = feeStructureUpdateSchema.parse(await readJson(request));
    return NextResponse.json(
      { feeStructure: await updateFeeStructure(context, input) },
      {
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  } catch (error) {
    return jsonError(error);
  }
}
