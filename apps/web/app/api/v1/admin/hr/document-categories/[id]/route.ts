import { NextResponse } from 'next/server';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';
import { requirePermission } from '@/lib/security/authorization';
import { HR_PERMISSIONS } from '@/lib/hr/constants';
import { uuidSchema } from '@sms/validation';
import { documentCategoryUpdateSchema } from '@/lib/hr/schemas';
import { updateDocumentCategory } from '@/lib/hr/settings';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, routeContext: RouteContext): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, HR_PERMISSIONS.settingsManage);
    assertCsrf(request, context);
    const { id } = await routeContext.params;
    const input = documentCategoryUpdateSchema.parse({
      ...((await readJson(request)) as object),
      id: uuidSchema.parse(id),
    });
    return NextResponse.json(
      { item: await updateDocumentCategory(context, input) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
