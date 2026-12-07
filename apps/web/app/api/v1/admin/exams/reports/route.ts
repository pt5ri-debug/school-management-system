import { NextResponse } from 'next/server';
import { getExaminationReport } from '@/lib/exams/results';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'exam.report.view');
    const params = new URL(request.url).searchParams;
    const type = params.get('type') ?? 'SCHEDULE';
    return NextResponse.json(
      {
        report: await getExaminationReport(context, {
          type,
          branchId: params.get('branchId') ?? undefined,
          academicYearId: params.get('academicYearId') ?? undefined,
          termId: params.get('termId') ?? undefined,
          sectionId: params.get('sectionId') ?? undefined,
          examId: params.get('examId') ?? undefined,
          subjectId: params.get('subjectId') ?? undefined,
          examPeriodId: params.get('examPeriodId') ?? undefined,
          studentId: params.get('studentId') ?? undefined,
        }),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
