import { NextResponse } from 'next/server';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';
import { requirePermission } from '@/lib/security/authorization';
import { HR_PERMISSIONS } from '@/lib/hr/constants';
import { attendanceCorrectionRequestSchema } from '@/lib/hr/schemas';
import { requestAttendanceCorrection } from '@/lib/hr/attendance';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, HR_PERMISSIONS.selfRequest);
    assertCsrf(request, context);
    const input = attendanceCorrectionRequestSchema.parse(await readJson(request));
    return NextResponse.json(
      { correction: await requestAttendanceCorrection(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
