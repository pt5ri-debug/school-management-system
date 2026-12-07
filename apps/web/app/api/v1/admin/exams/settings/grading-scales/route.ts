import { NextResponse } from 'next/server';
import { createGradingScaleSchema } from '@/lib/exams/schemas';
import { createGradingScale, listGradingScales } from '@/lib/exams/service';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'exam.settings.manage');
    return NextResponse.json(
      { gradingScales: await listGradingScales(context) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'exam.settings.manage');
    assertCsrf(request, context);
    const input = createGradingScaleSchema.parse(await readJson(request));
    return NextResponse.json(
      { gradingScale: await createGradingScale(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
