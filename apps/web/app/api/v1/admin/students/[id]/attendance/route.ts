import { NextResponse } from 'next/server';
import { reportQueryFrom } from '@/lib/attendance/http';
import { getAttendanceReport } from '@/lib/attendance/reports';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, route: RouteContext): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'attendance.report.view');
    const { id } = await route.params;
    const query = reportQueryFrom(request);
    const report = await getAttendanceReport(context, {
      ...query,
      type: 'STUDENT_HISTORY',
      studentId: id,
    });
    return NextResponse.json({ report }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return jsonError(error);
  }
}
