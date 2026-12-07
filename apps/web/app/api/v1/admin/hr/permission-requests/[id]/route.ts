import { NextResponse } from 'next/server';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';
import { requirePermission } from '@/lib/security/authorization';
import { HR_PERMISSIONS } from '@/lib/hr/constants';
import { uuidSchema } from '@sms/validation';
import { permissionRequestReviewSchema } from '@/lib/hr/schemas';
import { reviewPermissionRequest } from '@/lib/hr/leaves';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, routeContext: RouteContext): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, HR_PERMISSIONS.leaveApprove);
    assertCsrf(request, context);
    const { id } = await routeContext.params;
    const body = (await readJson(request)) as Record<string, unknown>;
    const input = permissionRequestReviewSchema.parse({
      ...body,
      permissionRequestId: uuidSchema.parse(String(body['permissionRequestId'] ?? id)),
    });
    return NextResponse.json(
      { permissionRequest: await reviewPermissionRequest(context, input) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
