import { getReportOverview, reportOverviewCsv } from '@/lib/student-affairs/reports';
import { reportQueryFrom } from '@/lib/student-affairs/http';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  try {
    const context = await requirePermission(request, 'student-affairs.report.export');
    const query = reportQueryFrom(request);
    const report = await getReportOverview(context, query);
    return new Response(reportOverviewCsv(report), {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="student-affairs-report.csv"',
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}
