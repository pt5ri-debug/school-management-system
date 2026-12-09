import { NextResponse } from 'next/server';
import { createOwnerLimit, listOwnerLimits } from '@/lib/owner/authority';
import { ownerApprovalLimitSchema } from '@/lib/owner/schemas';
import { OWNER_PERMISSIONS } from '@/lib/owner/constants';
import { requireAnyPermission, requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requireAnyPermission(request, [
      OWNER_PERMISSIONS.budgetView,
      OWNER_PERMISSIONS.settingsManage,
    ]);
    return NextResponse.json(
      { limits: await listOwnerLimits(context) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, OWNER_PERMISSIONS.settingsManage);
    assertCsrf(request, context);
    const input = ownerApprovalLimitSchema.parse(await readJson(request));
    return NextResponse.json(
      { limit: await createOwnerLimit(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
