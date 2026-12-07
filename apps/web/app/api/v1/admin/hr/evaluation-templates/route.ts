import { NextResponse } from 'next/server';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';
import { requirePermission } from '@/lib/security/authorization';
import { HR_PERMISSIONS } from '@/lib/hr/constants';
import { evaluationTemplateSchema } from '@/lib/hr/schemas';
import { createEvaluationTemplate, listEvaluationTemplates } from '@/lib/hr/performance';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, HR_PERMISSIONS.evaluationView);
    const url = new URL(request.url);
    return NextResponse.json(
      {
        templates: await listEvaluationTemplates(
          context,
          url.searchParams.get('branchId') ?? undefined,
        ),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, HR_PERMISSIONS.evaluationManage);
    assertCsrf(request, context);
    const input = evaluationTemplateSchema.parse(await readJson(request));
    return NextResponse.json(
      { template: await createEvaluationTemplate(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
