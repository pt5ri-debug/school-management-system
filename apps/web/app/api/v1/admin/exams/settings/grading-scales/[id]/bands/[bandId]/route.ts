import { NextResponse } from 'next/server';
import { updateGradingBandSchema } from '@/lib/exams/schemas';
import { updateGradingBand } from '@/lib/exams/service';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string; bandId: string }> },
): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'exam.settings.manage');
    assertCsrf(request, context);
    const { bandId } = await params;
    const input = updateGradingBandSchema.parse(await readJson(request));
    return NextResponse.json(
      { band: await updateGradingBand(context, bandId, input) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
