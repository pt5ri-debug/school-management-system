import { NextResponse } from 'next/server';
import { getStudentAffairsRecord } from '@/lib/student-affairs/records';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type RouteContext = { params: Promise<{ studentId: string }> };

export async function GET(request: Request, route: RouteContext): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'student-affairs.record.view');
    const { studentId } = await route.params;
    return NextResponse.json(
      { record: await getStudentAffairsRecord(context, studentId) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
