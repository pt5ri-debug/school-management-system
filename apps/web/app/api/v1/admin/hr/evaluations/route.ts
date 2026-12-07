import { NextResponse } from 'next/server';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';
import { requirePermission } from '@/lib/security/authorization';
import { HR_PERMISSIONS } from '@/lib/hr/constants';
import { evaluationSchema } from '@/lib/hr/schemas';
import { createEvaluation, listEvaluations } from '@/lib/hr/performance';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, HR_PERMISSIONS.evaluationView);
    const url = new URL(request.url);
    return NextResponse.json(
      {
        evaluations: await listEvaluations(context, {
          branchId: url.searchParams.get('branchId') ?? undefined,
          status: url.searchParams.get('status') ?? undefined,
          employeeId: url.searchParams.get('employeeId') ?? undefined,
        }),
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
    const input = evaluationSchema.parse(await readJson(request));
    return NextResponse.json(
      { evaluation: await createEvaluation(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
