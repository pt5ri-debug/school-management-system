import { NextResponse } from 'next/server';
import { rowsToCsv } from '@/lib/exams/csv';
import { getExaminationReport } from '@/lib/exams/results';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'exam.report.export');
    const params = new URL(request.url).searchParams;
    const type = params.get('type') ?? 'SCHEDULE';
    const report = await getExaminationReport(context, {
      type,
      branchId: params.get('branchId') ?? undefined,
      academicYearId: params.get('academicYearId') ?? undefined,
      termId: params.get('termId') ?? undefined,
      sectionId: params.get('sectionId') ?? undefined,
      examId: params.get('examId') ?? undefined,
      subjectId: params.get('subjectId') ?? undefined,
      examPeriodId: params.get('examPeriodId') ?? undefined,
      studentId: params.get('studentId') ?? undefined,
    });
    return new NextResponse(rowsToCsv(report.rows), {
      headers: {
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': `attachment; filename="exam-report-${type.toLowerCase()}.csv"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}
