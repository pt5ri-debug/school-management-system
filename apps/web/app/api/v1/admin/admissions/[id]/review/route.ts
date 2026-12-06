import { NextResponse } from 'next/server';
import { reviewApplicationSchema } from '@/lib/admissions/schemas';
import { reviewApplication } from '@/lib/admissions/applications';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, route: RouteContext): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'admission.application.review');
    assertCsrf(request, context);
    const { id } = await route.params;
    const input = reviewApplicationSchema.parse(await readJson(request));
    return NextResponse.json(
      { application: await reviewApplication(context, id, input) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
