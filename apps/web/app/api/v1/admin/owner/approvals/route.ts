import { NextResponse } from 'next/server';
import { createApprovalRequest, listApprovalRequests } from '@/lib/owner/approvals';
import { ownerApprovalCreateSchema, ownerListQuerySchema } from '@/lib/owner/schemas';
import { OWNER_PERMISSIONS } from '@/lib/owner/constants';
import { parseQuery } from '@/lib/finance/http';
import { requireAnyPermission, requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requireAnyPermission(request, [
      OWNER_PERMISSIONS.approvalView,
      OWNER_PERMISSIONS.oversightView,
    ]);
    return NextResponse.json(
      await listApprovalRequests(context, parseQuery(ownerListQuerySchema, request)),
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, OWNER_PERMISSIONS.approvalCreate);
    assertCsrf(request, context);
    const input = ownerApprovalCreateSchema.parse(await readJson(request));
    return NextResponse.json(
      { request: await createApprovalRequest(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
