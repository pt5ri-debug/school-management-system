import { NextResponse } from 'next/server';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';
import { requirePermission } from '@/lib/security/authorization';
import { HR_PERMISSIONS } from '@/lib/hr/constants';
import { uuidSchema } from '@sms/validation';
import { letterActionSchema } from '@/lib/hr/schemas';
import { actOnLetter } from '@/lib/hr/requests';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, routeContext: RouteContext): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, HR_PERMISSIONS.letterIssue);
    assertCsrf(request, context);
    const { id } = await routeContext.params;
    const body = (await readJson(request)) as Record<string, unknown>;
    const input = letterActionSchema.parse({
      ...body,
      letterId: uuidSchema.parse(String(body['letterId'] ?? id)),
    });
    return NextResponse.json(
      { letter: await actOnLetter(context, input) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
