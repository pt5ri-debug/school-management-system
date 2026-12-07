import { NextResponse } from 'next/server';
import { createExamSchema } from '@/lib/exams/schemas';
import { createExam, listExams } from '@/lib/exams/service';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'exam.view');
    const params = new URL(request.url).searchParams;
    const exams = await listExams(context, {
      branchId: params.get('branchId') ?? undefined,
      academicYearId: params.get('academicYearId') ?? undefined,
      sectionId: params.get('sectionId') ?? undefined,
      status: params.get('status') ?? undefined,
      search: params.get('search')?.trim() || undefined,
    });
    return NextResponse.json({ exams }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'exam.manage');
    assertCsrf(request, context);
    const input = createExamSchema.parse(await readJson(request));
    return NextResponse.json(
      { exam: await createExam(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
