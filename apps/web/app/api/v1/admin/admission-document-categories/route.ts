import { NextResponse } from 'next/server';
import { documentCategorySchema } from '@/lib/admissions/schemas';
import { createDocumentCategory } from '@/lib/admissions/settings';
import { listDocumentCategories } from '@/lib/admissions/documents';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'admission.application.view');
    return NextResponse.json(
      { categories: await listDocumentCategories(context) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'admission.settings.manage');
    assertCsrf(request, context);
    const input = documentCategorySchema.parse(await readJson(request));
    return NextResponse.json(
      { category: await createDocumentCategory(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
