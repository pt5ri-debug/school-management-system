import { NextResponse } from 'next/server';
import { createRequest, listRequests } from '@/lib/student-affairs/requests';
import { affairsListQueryFrom } from '@/lib/student-affairs/http';
import { createRequestSchema } from '@/lib/student-affairs/schemas';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'student-affairs.request.view');
    const page = await listRequests(context, affairsListQueryFrom(request));
    return NextResponse.json(
      { requests: page.items, pagination: page },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'student-affairs.request.create');
    assertCsrf(request, context);
    const input = createRequestSchema.parse(await readJson(request));
    return NextResponse.json(
      { request: await createRequest(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
