import { NextResponse } from 'next/server';
import { createGradingBandSchema } from '@/lib/exams/schemas';
import { createGradingBand } from '@/lib/exams/service';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'exam.settings.manage');
    assertCsrf(request, context);
    const input = createGradingBandSchema.parse(await readJson(request));
    return NextResponse.json(
      { band: await createGradingBand(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
