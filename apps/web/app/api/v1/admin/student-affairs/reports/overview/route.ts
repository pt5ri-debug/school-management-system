import { NextResponse } from 'next/server';
import { getReportOverview } from '@/lib/student-affairs/reports';
import { reportQueryFrom } from '@/lib/student-affairs/http';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'student-affairs.report.view');
    const query = reportQueryFrom(request);
    return NextResponse.json(
      { report: await getReportOverview(context, query) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
