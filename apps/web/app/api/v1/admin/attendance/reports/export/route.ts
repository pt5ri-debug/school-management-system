import { reportQueryFrom } from '@/lib/attendance/http';
import {
  csvFileName,
  getAttendanceReport,
  getRegisterReport,
  reportCsv,
} from '@/lib/attendance/reports';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  try {
    const context = await requirePermission(request, 'attendance.report.export');
    const query = reportQueryFrom(request);
    const report =
      query.type === 'DAILY_REGISTER' && query.registerId
        ? await getRegisterReport(context, query.registerId)
        : await getAttendanceReport(context, query);
    const csv = reportCsv(report);
    const fileName = csvFileName(report.type, report.from, report.to);
    return new Response(`\uFEFF${csv}`, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${fileName}"`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}
