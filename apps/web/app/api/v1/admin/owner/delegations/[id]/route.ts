import { NextResponse } from 'next/server';
import { getDelegation } from '@/lib/owner/delegations';
import { OWNER_PERMISSIONS } from '@/lib/owner/constants';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    const auth = await requirePermission(request, OWNER_PERMISSIONS.delegationView);
    const { id } = await context.params;
    return NextResponse.json(
      { delegation: await getDelegation(auth, id) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
