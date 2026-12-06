import { NextResponse } from 'next/server';
import { updateGrade } from '@/lib/academic/service';
import { updateGradeSchema } from '@/lib/academic/schemas';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, route: RouteContext): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'academic.grade.update');
    assertCsrf(request, context);
    const { id } = await route.params;
    const input = updateGradeSchema.parse(await readJson(request));
    return NextResponse.json(
      { grade: await updateGrade(context, id, input) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
