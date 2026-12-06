import { NextResponse } from 'next/server';
import { unlinkGuardianFromStudent } from '@/lib/admissions/people';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type RouteContext = { params: Promise<{ id: string; guardianId: string }> };

export async function DELETE(request: Request, route: RouteContext): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'guardian.manage');
    assertCsrf(request, context);
    const { id, guardianId } = await route.params;
    return NextResponse.json(
      { student: await unlinkGuardianFromStudent(context, id, guardianId) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
