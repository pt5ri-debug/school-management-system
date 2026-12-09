import { NextResponse } from 'next/server';
import { getOwnerSettings, updateOwnerSettings } from '@/lib/owner/authority';
import { ownerSettingsSchema } from '@/lib/owner/schemas';
import { OWNER_PERMISSIONS } from '@/lib/owner/constants';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, OWNER_PERMISSIONS.settingsManage);
    return NextResponse.json(
      { settings: await getOwnerSettings(context) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, OWNER_PERMISSIONS.settingsManage);
    assertCsrf(request, context);
    const input = ownerSettingsSchema.parse(await readJson(request));
    return NextResponse.json(
      { settings: await updateOwnerSettings(context, input) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
