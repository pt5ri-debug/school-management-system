import { NextResponse } from 'next/server';
import { calculateResultBatch, listResultBatches } from '@/lib/exams/results';
import { calculateResultBatchSchema } from '@/lib/exams/schemas';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'exam.result.view');
    const params = new URL(request.url).searchParams;
    return NextResponse.json(
      {
        batches: await listResultBatches(context, {
          branchId: params.get('branchId') ?? undefined,
          academicYearId: params.get('academicYearId') ?? undefined,
          termId: params.get('termId') ?? undefined,
          sectionId: params.get('sectionId') ?? undefined,
          status: params.get('status') ?? undefined,
        }),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'exam.result.calculate');
    assertCsrf(request, context);
    const input = calculateResultBatchSchema.parse(await readJson(request));
    return NextResponse.json(
      { batch: await calculateResultBatch(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
