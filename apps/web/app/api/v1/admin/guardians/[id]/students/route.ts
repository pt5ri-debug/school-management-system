import { NextResponse } from 'next/server';
import { linkGuardianStudentSchema } from '@/lib/admissions/schemas';
import { linkGuardianToStudent } from '@/lib/admissions/people';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, route: RouteContext): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'guardian.manage');
    assertCsrf(request, context);
    const { id } = await route.params;
    const input = linkGuardianStudentSchema.parse(await readJson(request));
    return NextResponse.json(
      {
        student: await linkGuardianToStudent(context, input.studentId, {
          guardianId: id,
          relationship: input.relationship,
          isPrimary: input.isPrimary,
          isEmergency: input.isEmergency,
          isAuthorizedPickup: input.isAuthorizedPickup,
          canReceiveCommunications: input.canReceiveCommunications,
        }),
      },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
