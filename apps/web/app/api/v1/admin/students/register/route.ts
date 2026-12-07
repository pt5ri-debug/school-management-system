import { NextResponse } from 'next/server';
import { registerStudent } from '@/lib/admissions/registration';
import { registerStudentSchema } from '@/lib/admissions/schemas';
import { requireAnyPermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requireAnyPermission(request, [
      'student.profile.create',
      'enrollment.create',
      'guardian.manage',
    ]);
    assertCsrf(request, context);
    const input = registerStudentSchema.parse(await readJson(request));
    return NextResponse.json(
      { student: await registerStudent(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
