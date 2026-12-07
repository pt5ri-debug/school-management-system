import { NextResponse } from 'next/server';
import { getLibrarySettings, listLibraries, saveLibrarySettings } from '@/lib/library/settings';
import { librarySettingsSchema } from '@/lib/library/schemas';
import { LIBRARY_PERMISSIONS } from '@/lib/library/constants';
import { requireAnyPermission, requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requireAnyPermission(request, [
      LIBRARY_PERMISSIONS.settingsManage,
      LIBRARY_PERMISSIONS.dashboardView,
    ]);
    const url = new URL(request.url);
    const branchId = url.searchParams.get('branchId');
    return NextResponse.json(
      branchId
        ? { settings: await getLibrarySettings(context, branchId) }
        : { libraries: await listLibraries(context) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, LIBRARY_PERMISSIONS.settingsManage);
    assertCsrf(request, context);
    const input = librarySettingsSchema.parse(await readJson(request));
    return NextResponse.json(
      { settings: await saveLibrarySettings(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
