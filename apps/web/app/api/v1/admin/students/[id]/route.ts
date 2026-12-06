import { NextResponse } from 'next/server';
import { updateStudentSchema } from '@/lib/admissions/schemas';
import { getStudent, updateStudent } from '@/lib/admissions/people';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, route: RouteContext): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'student.profile.view');
    const { id } = await route.params;
    return NextResponse.json(
      { student: await getStudent(context, id) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request, route: RouteContext): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'student.profile.update');
    assertCsrf(request, context);
    const { id } = await route.params;
    const input = updateStudentSchema.parse(await readJson(request));
    return NextResponse.json(
      { student: await updateStudent(context, id, input) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
