import { NextResponse } from 'next/server';
import { rejectApplicationSchema } from '@/lib/admissions/schemas';
import { rejectApplication } from '@/lib/admissions/applications';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, route: RouteContext): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'admission.application.reject');
    assertCsrf(request, context);
    const { id } = await route.params;
    const input = rejectApplicationSchema.parse(await readJson(request));
    return NextResponse.json(
      { application: await rejectApplication(context, id, input.reason) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
