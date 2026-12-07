import { NextResponse } from 'next/server';
import { reportQueryFrom } from '@/lib/attendance/http';
import { getAttendanceReport, getRegisterReport } from '@/lib/attendance/reports';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'attendance.report.view');
    const query = reportQueryFrom(request);
    const report =
      query.type === 'DAILY_REGISTER' && query.registerId
        ? await getRegisterReport(context, query.registerId)
        : await getAttendanceReport(context, query);
    return NextResponse.json({ report }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return jsonError(error);
  }
}
