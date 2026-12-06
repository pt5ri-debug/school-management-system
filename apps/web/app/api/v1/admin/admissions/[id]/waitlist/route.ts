import { NextResponse } from 'next/server';
import { waitlistApplicationSchema } from '@/lib/admissions/schemas';
import { waitlistApplication } from '@/lib/admissions/applications';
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
    const input = waitlistApplicationSchema.parse(await readJson(request));
    return NextResponse.json(
      { application: await waitlistApplication(context, id, input.reason) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
