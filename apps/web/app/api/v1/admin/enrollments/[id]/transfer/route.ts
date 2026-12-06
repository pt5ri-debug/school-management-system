import { NextResponse } from 'next/server';
import { transferEnrollmentSchema } from '@/lib/admissions/schemas';
import { transferEnrollment } from '@/lib/admissions/enrollments';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, route: RouteContext): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'enrollment.transfer');
    assertCsrf(request, context);
    const { id } = await route.params;
    const input = transferEnrollmentSchema.parse(await readJson(request));
    return NextResponse.json(
      { enrollment: await transferEnrollment(context, id, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
