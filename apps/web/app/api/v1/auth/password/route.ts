import { NextResponse } from 'next/server';
import { changePassword } from '@/lib/security/auth';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';
import { requireAuth } from '@/lib/security/authorization';
import { changePasswordSchema } from '@/lib/security/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requireAuth(request);
    assertCsrf(request, context);
    const input = changePasswordSchema.parse(await readJson(request));
    await changePassword(context, input.currentPassword, input.newPassword);
    return new NextResponse(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return jsonError(error);
  }
}
