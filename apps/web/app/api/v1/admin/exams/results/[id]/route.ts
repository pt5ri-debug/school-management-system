import { NextResponse } from 'next/server';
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
    return NextResponse.json(
      { batch: await getResultBatch(context, id) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
