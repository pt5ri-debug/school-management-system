import { NextResponse } from 'next/server';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';
import { requireAnyPermission, requirePermission } from '@/lib/security/authorization';
import { HR_PERMISSIONS } from '@/lib/hr/constants';
import { permissionRequestSchema } from '@/lib/hr/schemas';
import { createPermissionRequest, listPermissionRequests } from '@/lib/hr/leaves';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, HR_PERMISSIONS.leaveView);
    const url = new URL(request.url);
    return NextResponse.json(
      {
        permissionRequests: await listPermissionRequests(context, {
          branchId: url.searchParams.get('branchId') ?? undefined,
          status: url.searchParams.get('status') ?? undefined,
        }),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requireAnyPermission(request, [
      HR_PERMISSIONS.leaveManage,
      HR_PERMISSIONS.selfRequest,
    ]);
    assertCsrf(request, context);
    const input = permissionRequestSchema.parse(await readJson(request));
    return NextResponse.json(
      { permissionRequest: await createPermissionRequest(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
