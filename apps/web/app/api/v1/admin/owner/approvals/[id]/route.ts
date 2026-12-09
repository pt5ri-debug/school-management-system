import { NextResponse } from 'next/server';
import { getApprovalRequestById } from '@/lib/owner/approvals';
import { OWNER_PERMISSIONS } from '@/lib/owner/constants';
import { requireAnyPermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    const auth = await requireAnyPermission(request, [
      OWNER_PERMISSIONS.approvalView,
      OWNER_PERMISSIONS.oversightView,
    ]);
    const { id } = await context.params;
    return NextResponse.json(
      { request: await getApprovalRequestById(auth, id) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
