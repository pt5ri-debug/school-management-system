import { NextResponse } from 'next/server';
import { updateExamPeriod } from '@/lib/exams/management';
import { updateExamPeriodSchema } from '@/lib/exams/schemas';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'exam.period.manage');
    assertCsrf(request, context);
    const { id } = await params;
    const input = updateExamPeriodSchema.parse(await readJson(request));
    return NextResponse.json(
      { period: await updateExamPeriod(context, id, input) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
