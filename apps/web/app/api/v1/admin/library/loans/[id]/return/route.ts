import { NextResponse } from 'next/server';
import { returnBook } from '@/lib/library/circulation';
import { returnSchema } from '@/lib/library/schemas';
import { LIBRARY_PERMISSIONS } from '@/lib/library/constants';
import { requirePermission } from '@/lib/security/authorization';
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
    const auth = await requirePermission(request, LIBRARY_PERMISSIONS.return);
    assertCsrf(request, auth);
    const { id } = await context.params;
    const body = (await readJson(request)) as Record<string, unknown>;
    const input = returnSchema.parse({ ...body, loanId: id });
    return NextResponse.json(
      { result: await returnBook(auth, input) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
