import { NextResponse } from 'next/server';
import { login } from '@/lib/security/auth';
import { SecurityError, jsonError } from '@/lib/security/errors';
import { assertSameOrigin, applySessionCookies, readJson } from '@/lib/security/http';
import { loginSchema } from '@/lib/security/schemas';
import { getSessionToken } from '@/lib/security/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const input = loginSchema.parse(await readJson(request));
    const result = await login(input, request, getSessionToken(request));
    const response = NextResponse.json({ user: result.user });
    applySessionCookies(response, result.session);
    return response;
  } catch (error) {
    if (error instanceof SecurityError) return jsonError(error);
    return jsonError(error);
  }
}
