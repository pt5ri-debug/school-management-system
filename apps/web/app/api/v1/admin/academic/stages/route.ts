import { NextResponse } from 'next/server';
import { listEducationalStages } from '@/lib/academic/service';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { createEducationalStage } from '@/lib/academic/service';
import { createEducationalStageSchema } from '@/lib/academic/schemas';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'academic.stage.view');
    return NextResponse.json(
      { stages: await listEducationalStages(context) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'academic.stage.create');
    assertCsrf(request, context);
    const input = createEducationalStageSchema.parse(await readJson(request));
    return NextResponse.json(
      { stage: await createEducationalStage(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
