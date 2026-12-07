import { NextResponse } from 'next/server';
import { assignExamTeacher, removeExamTeacher } from '@/lib/exams/management';
import { assignExamTeacherSchema } from '@/lib/exams/schemas';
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
    const context = await requirePermission(request, 'exam.assignment.manage');
    assertCsrf(request, context);
    const { id } = await params;
    const input = assignExamTeacherSchema.parse(await readJson(request));
    await assignExamTeacher(context, id, input);
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'exam.assignment.manage');
    assertCsrf(request, context);
    const { id } = await params;
    const userId = new URL(request.url).searchParams.get('userId');
    if (!userId) return NextResponse.json({ message: 'userId is required' }, { status: 400 });
    await removeExamTeacher(context, id, userId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
