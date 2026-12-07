import { NextResponse } from 'next/server';
import { transitionMakeup } from '@/lib/exams/workflow';
import { makeupDecisionSchema } from '@/lib/exams/schemas';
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
    const context = await requirePermission(request, 'exam.makeup.manage');
    assertCsrf(request, context);
    const { id } = await params;
    const input = makeupDecisionSchema.parse(await readJson(request));
    return NextResponse.json(
      { makeup: await transitionMakeup(context, id, input) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
