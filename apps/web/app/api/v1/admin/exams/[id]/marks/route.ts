import { NextResponse } from 'next/server';
import { saveExamMarksSchema } from '@/lib/exams/schemas';
import { saveExamMarks } from '@/lib/exams/service';
import { requireAuth } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requireAuth(request);
    assertCsrf(request, context);
    const { id } = await params;
    const input = saveExamMarksSchema.parse(await readJson(request));
    return NextResponse.json(
      { exam: await saveExamMarks(context, id, input) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
