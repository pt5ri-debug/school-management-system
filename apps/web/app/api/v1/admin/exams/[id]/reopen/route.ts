import { NextResponse } from 'next/server';
import { examReasonSchema } from '@/lib/exams/schemas';
import { reopenExam } from '@/lib/exams/service';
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
    const context = await requirePermission(request, 'exam.correction');
    assertCsrf(request, context);
    const { id } = await params;
    const { reason } = examReasonSchema.parse(await readJson(request));
    return NextResponse.json(
      { exam: await reopenExam(context, id, reason) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
