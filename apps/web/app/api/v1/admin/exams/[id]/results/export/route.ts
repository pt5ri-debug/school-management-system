import { NextResponse } from 'next/server';
import { centiToText, getExamResults } from '@/lib/exams/service';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function csvCell(value: string | number | null | undefined): string {
  const text = value === null || value === undefined ? '' : String(value);
  const safe = typeof value === 'string' && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[",\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'exam.report.view');
    const { id } = await params;
    const { exam, results } = await getExamResults(context, id);
    const rows: Array<Array<string | number | null>> = [
      [
        'Student number',
        'Student',
        'Subject',
        'Score',
        'Maximum',
        'Percentage (basis points)',
        'Grade',
        'Absent',
        'Missing',
        'Below configured pass mark',
      ],
    ];
    for (const student of results) {
      for (const subject of student.subjects) {
        rows.push([
          student.studentNumber,
          student.nameEn,
          subject.subjectNameEn,
          centiToText(subject.scoreCenti),
          centiToText(subject.maxMarkCenti),
          subject.percentageBasisPoints,
          subject.gradeLabelEn,
          subject.isAbsent ? 'yes' : 'no',
          subject.isMissing ? 'yes' : 'no',
          subject.belowConfiguredPassMark ? 'yes' : 'no',
        ]);
      }
      rows.push([
        student.studentNumber,
        student.nameEn,
        'Overall (entered subjects)',
        centiToText(student.totalScoreCenti),
        centiToText(student.totalMaxCenti),
        student.percentageBasisPoints,
        student.gradeLabelEn,
        '',
        student.missingSubjectCount > 0 ? `${student.missingSubjectCount} missing` : '',
        '',
      ]);
    }
    const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(',')).join('\n')}\n`;
    return new NextResponse(csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${exam.code.replace(/[^A-Za-z0-9._-]/g, '_')}-results.csv"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}
