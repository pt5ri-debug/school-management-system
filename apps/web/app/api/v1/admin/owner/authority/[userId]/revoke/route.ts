import { NextResponse } from 'next/server';
import { revokeOwnerAuthority } from '@/lib/owner/authority';
import { ownerAuthorityRevokeSchema } from '@/lib/owner/schemas';
import { OWNER_PERMISSIONS } from '@/lib/owner/constants';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(
  request: Request,
  context: { params: Promise<{ userId: string }> },
): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const auth = await requirePermission(request, OWNER_PERMISSIONS.authorityManage);
    assertCsrf(request, auth);
    const { userId } = await context.params;
    const input = ownerAuthorityRevokeSchema.parse(await readJson(request));
    return NextResponse.json(
      { grant: await revokeOwnerAuthority(auth, userId, input) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
