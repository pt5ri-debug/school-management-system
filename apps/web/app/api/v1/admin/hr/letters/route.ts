import { NextResponse } from 'next/server';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';
import { requirePermission } from '@/lib/security/authorization';
import { HR_PERMISSIONS } from '@/lib/hr/constants';
import { letterIssueSchema } from '@/lib/hr/schemas';
import { issueLetter, listLetters } from '@/lib/hr/requests';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, HR_PERMISSIONS.requestView);
    const url = new URL(request.url);
    return NextResponse.json(
      {
        letters: await listLetters(context, {
          branchId: url.searchParams.get('branchId') ?? undefined,
          employeeId: url.searchParams.get('employeeId') ?? undefined,
          status: url.searchParams.get('status') ?? undefined,
        }),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, HR_PERMISSIONS.letterIssue);
    assertCsrf(request, context);
    const input = letterIssueSchema.parse(await readJson(request));
    return NextResponse.json(
      { letter: await issueLetter(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
