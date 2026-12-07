import { NextResponse } from 'next/server';
import { listMarkRegisters } from '@/lib/exams/workflow';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'exam.view');
    const params = new URL(request.url).searchParams;
    return NextResponse.json(
      {
        registers: await listMarkRegisters(context, {
          branchId: params.get('branchId') ?? undefined,
          examId: params.get('examId') ?? undefined,
          status: params.get('status') ?? undefined,
          subjectId: params.get('subjectId') ?? undefined,
        }),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
