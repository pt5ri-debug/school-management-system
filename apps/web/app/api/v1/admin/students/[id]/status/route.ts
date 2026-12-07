import { NextResponse } from 'next/server';
import { studentStatusSchema } from '@/lib/admissions/schemas';
import { changeStudentStatus } from '@/lib/admissions/people';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, route: RouteContext): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'student.profile.archive');
    assertCsrf(request, context);
    const { id } = await route.params;
    const input = studentStatusSchema.parse(await readJson(request));
    return NextResponse.json(
      {
        student: await changeStudentStatus(
          context,
          id,
          input.status,
          input.reason,
          input.effectiveDate,
        ),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
