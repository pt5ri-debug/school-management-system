import { NextResponse } from 'next/server';
import { listRequestTypes } from '@/lib/student-affairs/requests';
import { saveRequestType } from '@/lib/student-affairs/settings';
import { requestTypeSchema } from '@/lib/student-affairs/schemas';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'student-affairs.request.view');
    return NextResponse.json(
      { requestTypes: await listRequestTypes(context) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'student-affairs.settings.manage');
    assertCsrf(request, context);
    const input = requestTypeSchema.parse(await readJson(request));
    return NextResponse.json(
      { requestType: await saveRequestType(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
