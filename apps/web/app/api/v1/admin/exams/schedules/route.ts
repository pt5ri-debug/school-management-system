import { NextResponse } from 'next/server';
import { listExamSchedules } from '@/lib/exams/management';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'exam.view');
    const params = new URL(request.url).searchParams;
    const from = params.get('from');
    const to = params.get('to');
    return NextResponse.json(
      {
        schedules: await listExamSchedules(context, {
          branchId: params.get('branchId') ?? undefined,
          academicYearId: params.get('academicYearId') ?? undefined,
          termId: params.get('termId') ?? undefined,
          periodId: params.get('periodId') ?? undefined,
          sectionId: params.get('sectionId') ?? undefined,
          from: from ? new Date(from) : undefined,
          to: to ? new Date(to) : undefined,
          includeCancelled: params.get('includeCancelled') === 'true',
        }),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
