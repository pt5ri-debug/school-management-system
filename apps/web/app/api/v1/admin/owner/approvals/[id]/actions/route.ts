import { NextResponse } from 'next/server';
import { performApprovalAction } from '@/lib/owner/approvals';
import { ownerApprovalActionSchema } from '@/lib/owner/schemas';
import { requireAuth } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const auth = await requireAuth(request);
    assertCsrf(request, auth);
    const { id } = await context.params;
    const input = ownerApprovalActionSchema.parse(await readJson(request));
    return NextResponse.json(
      { request: await performApprovalAction(auth, id, input) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
