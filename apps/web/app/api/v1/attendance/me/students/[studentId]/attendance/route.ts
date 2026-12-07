import { NextResponse } from 'next/server';
import { getLinkedStudentAttendance } from '@/lib/attendance/visibility';
import { requireAuth } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type RouteContext = { params: Promise<{ studentId: string }> };

export async function GET(request: Request, route: RouteContext): Promise<NextResponse> {
  try {
    const context = await requireAuth(request);
    const { studentId } = await route.params;
    const params = new URL(request.url).searchParams;
    return NextResponse.json(
      {
        attendance: await getLinkedStudentAttendance(
          context,
          studentId,
          params.get('from') ?? undefined,
          params.get('to') ?? undefined,
        ),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
