import { NextResponse } from 'next/server';
import { updateDocumentCategorySchema } from '@/lib/admissions/schemas';
import { updateDocumentCategory } from '@/lib/admissions/settings';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, route: RouteContext): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'admission.settings.manage');
    assertCsrf(request, context);
    const { id } = await route.params;
    const input = updateDocumentCategorySchema.parse(await readJson(request));
    return NextResponse.json(
      { category: await updateDocumentCategory(context, id, input) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
