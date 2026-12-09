import { NextResponse } from 'next/server';
import { grantOwnerAuthority, listOwnerAuthorities } from '@/lib/owner/authority';
import { ownerAuthorityGrantSchema } from '@/lib/owner/schemas';
import { OWNER_PERMISSIONS } from '@/lib/owner/constants';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, OWNER_PERMISSIONS.authorityManage);
    return NextResponse.json(
      { grants: await listOwnerAuthorities(context) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, OWNER_PERMISSIONS.authorityManage);
    assertCsrf(request, context);
    const input = ownerAuthorityGrantSchema.parse(await readJson(request));
    return NextResponse.json(
      { grant: await grantOwnerAuthority(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
