import { NextResponse } from 'next/server';
import { getBookTitle, updateBookTitle } from '@/lib/library/catalog';
import { catalogTitleUpdateSchema } from '@/lib/library/schemas';
import { LIBRARY_PERMISSIONS } from '@/lib/library/constants';
import { requireAnyPermission, requirePermission } from '@/lib/security/authorization';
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
      LIBRARY_PERMISSIONS.catalogView,
      LIBRARY_PERMISSIONS.dashboardView,
    ]);
    const { id } = await context.params;
    return NextResponse.json(
      { title: await getBookTitle(auth, id) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const auth = await requirePermission(request, LIBRARY_PERMISSIONS.catalogManage);
    assertCsrf(request, auth);
    const { id } = await context.params;
    const input = catalogTitleUpdateSchema.parse(await readJson(request));
    return NextResponse.json(
      { title: await updateBookTitle(auth, id, input) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
