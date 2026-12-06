import { NextResponse } from 'next/server';
import { logout } from '@/lib/security/auth';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, clearSessionCookies } from '@/lib/security/http';
import { requireAuth } from '@/lib/security/authorization';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requireAuth(request);
    assertCsrf(request, context);
    await logout(context);
    const response = new NextResponse(null, { status: 204 });
    clearSessionCookies(response);
    return response;
  } catch (error) {
    return jsonError(error);
  }
}
