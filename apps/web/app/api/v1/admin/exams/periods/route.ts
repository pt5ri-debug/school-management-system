import { NextResponse } from 'next/server';
import { createExamPeriod, listExamPeriods } from '@/lib/exams/management';
import { createExamPeriodSchema } from '@/lib/exams/schemas';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'exam.view');
    const params = new URL(request.url).searchParams;
    return NextResponse.json(
      {
        periods: await listExamPeriods(context, {
          branchId: params.get('branchId') ?? undefined,
          academicYearId: params.get('academicYearId') ?? undefined,
          termId: params.get('termId') ?? undefined,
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
    const context = await requirePermission(request, 'exam.period.manage');
    assertCsrf(request, context);
    const input = createExamPeriodSchema.parse(await readJson(request));
    return NextResponse.json(
      { period: await createExamPeriod(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
