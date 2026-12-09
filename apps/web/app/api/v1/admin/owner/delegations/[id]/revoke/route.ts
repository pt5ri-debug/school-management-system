import { NextResponse } from 'next/server';
import { revokeDelegation } from '@/lib/owner/delegations';
import { ownerDelegationRevokeSchema } from '@/lib/owner/schemas';
import { OWNER_PERMISSIONS } from '@/lib/owner/constants';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const auth = await requirePermission(request, OWNER_PERMISSIONS.delegationManage);
    assertCsrf(request, auth);
    const { id } = await context.params;
    const input = ownerDelegationRevokeSchema.parse(await readJson(request));
    return NextResponse.json(
      { delegation: await revokeDelegation(auth, id, input) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
