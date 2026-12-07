import { NextResponse } from 'next/server';
import { createAssessmentCategory, listAssessmentCategories } from '@/lib/exams/management';
import { createAssessmentCategorySchema } from '@/lib/exams/schemas';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'exam.view');
    return NextResponse.json(
      { categories: await listAssessmentCategories(context) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'exam.category.manage');
    assertCsrf(request, context);
    const input = createAssessmentCategorySchema.parse(await readJson(request));
    return NextResponse.json(
      { category: await createAssessmentCategory(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
