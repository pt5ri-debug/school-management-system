import { NextResponse } from 'next/server';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';
import { requirePermission } from '@/lib/security/authorization';
import { HR_PERMISSIONS } from '@/lib/hr/constants';
import { trainingAttendeeSchema } from '@/lib/hr/schemas';
import { listTrainingAttendees, saveTrainingAttendee } from '@/lib/hr/training';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, HR_PERMISSIONS.trainingView);
    const url = new URL(request.url);
    return NextResponse.json(
      {
        attendees: await listTrainingAttendees(
          context,
          url.searchParams.get('courseId') ?? undefined,
        ),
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
    const input = trainingAttendeeSchema.parse(await readJson(request));
    return NextResponse.json(
      { attendee: await saveTrainingAttendee(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
