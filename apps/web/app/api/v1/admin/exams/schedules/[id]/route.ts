import { NextResponse } from 'next/server';
import { getExamSchedule, updateExamSchedule } from '@/lib/exams/management';
import { examScheduleSchema } from '@/lib/exams/schemas';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'exam.view');
    const { id } = await params;
    return NextResponse.json(
      { schedule: await getExamSchedule(context, id) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'exam.schedule.manage');
    assertCsrf(request, context);
    const { id } = await params;
    const input = examScheduleSchema.parse(await readJson(request));
    return NextResponse.json(
      { schedule: await updateExamSchedule(context, id, input) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
