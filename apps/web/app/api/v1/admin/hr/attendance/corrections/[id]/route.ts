import { NextResponse } from 'next/server';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';
import { HR_PERMISSIONS } from '@/lib/hr/constants';
import { uuidSchema } from '@sms/validation';
import { attendanceCorrectionReviewSchema } from '@/lib/hr/schemas';
import { reviewAttendanceCorrection } from '@/lib/hr/attendance';
import { requireAnyPermission } from '@/lib/security/authorization';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, routeContext: RouteContext): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requireAnyPermission(request, [
      HR_PERMISSIONS.attendanceCorrectionApprove,
    ]);
    assertCsrf(request, context);
    const { id } = await routeContext.params;
    const body = (await readJson(request)) as Record<string, unknown>;
    const input = attendanceCorrectionReviewSchema.parse({
      ...body,
      correctionId: uuidSchema.parse(String(body['correctionId'] ?? id)),
    });
    return NextResponse.json(
      { result: await reviewAttendanceCorrection(context, input) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
