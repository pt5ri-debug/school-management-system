import { NextResponse } from 'next/server';
import { admissionListQueryFrom } from '@/lib/admissions/http';
import { createEnrollmentSchema } from '@/lib/admissions/schemas';
import { createEnrollment, listEnrollments } from '@/lib/admissions/enrollments';
import { requireAnyPermission, requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'enrollment.view');
    const page = await listEnrollments(context, admissionListQueryFrom(request));
    return NextResponse.json(
      { enrollments: page.items, pagination: page },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requireAnyPermission(request, [
      'enrollment.create',
      'enrollment.readmit',
    ]);
    assertCsrf(request, context);
    const input = createEnrollmentSchema.parse(await readJson(request));
    return NextResponse.json(
      { enrollment: await createEnrollment(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
