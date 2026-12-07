import { NextResponse } from 'next/server';
import { updateExamSubjectSchema } from '@/lib/exams/schemas';
import { updateExamSubject } from '@/lib/exams/service';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string; subjectId: string }> },
): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'exam.manage');
    assertCsrf(request, context);
    const { id, subjectId } = await params;
    const input = updateExamSubjectSchema.parse(await readJson(request));
    return NextResponse.json(
      { exam: await updateExamSubject(context, id, subjectId, input) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
