import { NextResponse } from 'next/server';
import { applicationDocumentReviewSchema } from '@/lib/admissions/schemas';
import { reviewApplicationDocument } from '@/lib/admissions/documents';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type RouteContext = { params: Promise<{ id: string; documentId: string }> };

export async function PATCH(request: Request, route: RouteContext): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'student.document.review');
    assertCsrf(request, context);
    const { id, documentId } = await route.params;
    const input = applicationDocumentReviewSchema.parse(await readJson(request));
    return NextResponse.json(
      { document: await reviewApplicationDocument(context, id, documentId, input) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
