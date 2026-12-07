import { NextResponse } from 'next/server';
import { getCopy, updateCopyStatus } from '@/lib/library/copies';
import { copyStatusSchema } from '@/lib/library/schemas';
import { LIBRARY_PERMISSIONS } from '@/lib/library/constants';
import { requireAnyPermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    const auth = await requireAnyPermission(request, [
      LIBRARY_PERMISSIONS.copiesView,
      LIBRARY_PERMISSIONS.dashboardView,
    ]);
    const { id } = await context.params;
    return NextResponse.json(
      { copy: await getCopy(auth, id) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const auth = await requireAnyPermission(request, [
      LIBRARY_PERMISSIONS.copiesManage,
      LIBRARY_PERMISSIONS.inventoryManage,
    ]);
    assertCsrf(request, auth);
    const { id } = await context.params;
    const input = copyStatusSchema.parse(await readJson(request));
    return NextResponse.json(
      { copy: await updateCopyStatus(auth, id, input) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
