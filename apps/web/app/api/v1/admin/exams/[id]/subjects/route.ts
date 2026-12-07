import { NextResponse } from 'next/server';
import { createExamSubjectSchema } from '@/lib/exams/schemas';
import { addExamSubject } from '@/lib/exams/service';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'exam.manage');
    assertCsrf(request, context);
    const { id } = await params;
    const input = createExamSubjectSchema.parse(await readJson(request));
    return NextResponse.json(
      { exam: await addExamSubject(context, id, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
