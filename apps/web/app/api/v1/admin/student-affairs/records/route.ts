import { NextResponse } from 'next/server';
import { listStudentAffairsRecords } from '@/lib/student-affairs/records';
import { affairsListQueryFrom } from '@/lib/student-affairs/http';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'student-affairs.record.view');
    const page = await listStudentAffairsRecords(context, affairsListQueryFrom(request));
    return NextResponse.json(
      { records: page.items, pagination: page },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
