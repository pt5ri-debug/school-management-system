import { NextResponse } from 'next/server';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';
import { requirePermission } from '@/lib/security/authorization';
import { HR_PERMISSIONS } from '@/lib/hr/constants';
import { uuidSchema } from '@sms/validation';
import { teacherAssignmentSchema } from '@/lib/hr/schemas';
import { createTeacherAssignment } from '@/lib/hr/teachers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, routeContext: RouteContext): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, HR_PERMISSIONS.teacherManage);
    assertCsrf(request, context);
    const { id } = await routeContext.params;
    const input = teacherAssignmentSchema.parse({
      ...((await readJson(request)) as object),
      employeeId: uuidSchema.parse(id),
    });
    return NextResponse.json(
      { item: await createTeacherAssignment(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
