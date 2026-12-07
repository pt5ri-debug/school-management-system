import { NextResponse } from 'next/server';
import { getMyStudentResults } from '@/lib/exams/results';
import { requireAuth } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    const context = await requireAuth(request);
    const { id } = await params;
    return NextResponse.json(
      { results: await getMyStudentResults(context, id) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
