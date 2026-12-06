import { NextResponse } from 'next/server';
import { updateClassroom } from '@/lib/academic/service';
import { updateClassroomSchema } from '@/lib/academic/schemas';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, route: RouteContext): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'academic.classroom.update');
    assertCsrf(request, context);
    const { id } = await route.params;
    const input = updateClassroomSchema.parse(await readJson(request));
    return NextResponse.json(
      { classroom: await updateClassroom(context, id, input) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
