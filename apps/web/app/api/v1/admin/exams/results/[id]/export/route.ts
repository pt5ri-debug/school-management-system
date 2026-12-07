import { NextResponse } from 'next/server';
import { rowsToCsv } from '@/lib/exams/csv';
import { getResultBatch } from '@/lib/exams/results';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'exam.result.view');
    const { id } = await params;
    const batch = await getResultBatch(context, id);
    const rows = batch.students.map((student) => ({
      batchCode: batch.code,
      status: batch.status,
      studentNumber: student.studentNumber,
      studentName: student.nameEn,
      percentageBasisPoints: student.percentageBasisPoints,
      grade: student.gradeLabelEn,
      isPass: student.isPass,
      missingComponents: student.missingComponentCount,
      absentComponents: student.absentComponentCount,
    }));
    return new NextResponse(rowsToCsv(rows), {
      headers: {
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': `attachment; filename="results-${batch.code}.csv"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}
