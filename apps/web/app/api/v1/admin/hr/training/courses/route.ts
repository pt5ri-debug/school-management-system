import { NextResponse } from 'next/server';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';
import { requirePermission } from '@/lib/security/authorization';
import { HR_PERMISSIONS } from '@/lib/hr/constants';
import { trainingCourseSchema } from '@/lib/hr/schemas';
import { createTrainingCourse, listTrainingCourses } from '@/lib/hr/training';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, HR_PERMISSIONS.trainingView);
    const url = new URL(request.url);
    return NextResponse.json(
      {
        courses: await listTrainingCourses(context, url.searchParams.get('branchId') ?? undefined),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, HR_PERMISSIONS.trainingManage);
    assertCsrf(request, context);
    const input = trainingCourseSchema.parse(await readJson(request));
    return NextResponse.json(
      { course: await createTrainingCourse(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
