import 'server-only';
import { NextResponse } from 'next/server';
import { getEnvironment } from '../env';
import { CSRF_COOKIE, CSRF_HEADER, SESSION_COOKIE } from './constants';
import { SecurityError } from './errors';
import { getCsrfCookie, type AuthContext } from './session';
import { hashToken, safeEqual } from './tokens';

const MAX_JSON_BYTES = 64 * 1024;

export function isSecureCookie(): boolean {
  const env = getEnvironment();
  return env.SESSION_COOKIE_SECURE || env.APP_ORIGIN?.startsWith('https://') === true;
}

export function assertSameOrigin(request: Request): void {
  const origin = request.headers.get('origin');
  if (!origin) {
    return;
  }

  const configured = getEnvironment().APP_ORIGIN;
  const expected = configured ?? new URL(request.url).origin;
  if (origin !== expected) {
    throw new SecurityError(403, 'invalid_origin', 'Request origin is not allowed');
  }
}

export function assertCsrf(request: Request, context: AuthContext): void {
  const headerToken = request.headers.get(CSRF_HEADER);
  const cookieToken = getCsrfCookie(request);
  if (!headerToken || !cookieToken || !safeEqual(headerToken, cookieToken)) {
    throw new SecurityError(403, 'csrf_failed', 'Request could not be verified');
  }
  if (!safeEqual(hashToken(headerToken), context.csrfTokenHash)) {
    throw new SecurityError(403, 'csrf_failed', 'Request could not be verified');
  }
}

export async function readJson(request: Request): Promise<unknown> {
  const contentType = request.headers.get('content-type') ?? '';
  if (!contentType.toLowerCase().startsWith('application/json')) {
    throw new SecurityError(415, 'unsupported_media_type', 'Request must be JSON');
  }
  const length = Number(request.headers.get('content-length') ?? '0');
  if (Number.isFinite(length) && length > MAX_JSON_BYTES) {
    throw new SecurityError(413, 'payload_too_large', 'Request body is too large');
  }
  const text = await request.text();
  if (Buffer.byteLength(text, 'utf8') > MAX_JSON_BYTES) {
    throw new SecurityError(413, 'payload_too_large', 'Request body is too large');
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new SecurityError(400, 'invalid_json', 'Request body is not valid JSON');
  }
}

export function sessionCookieOptions(expires: Date) {
  return {
    httpOnly: true,
    sameSite: 'strict' as const,
    secure: isSecureCookie(),
    path: '/',
    expires,
  };
}

export function csrfCookieOptions(expires: Date) {
  return {
    httpOnly: false,
    sameSite: 'strict' as const,
    secure: isSecureCookie(),
    path: '/',
    expires,
  };
}

export function applySessionCookies(
  response: NextResponse,
  session: { token: string; csrfToken: string; expiresAt: Date },
): void {
  response.cookies.set(SESSION_COOKIE, session.token, sessionCookieOptions(session.expiresAt));
  response.cookies.set(CSRF_COOKIE, session.csrfToken, csrfCookieOptions(session.expiresAt));
  response.headers.set('Cache-Control', 'no-store');
  response.headers.set('Pragma', 'no-cache');
}

export function clearSessionCookies(response: NextResponse): void {
  const expired = new Date(0);
  response.cookies.set(SESSION_COOKIE, '', { ...sessionCookieOptions(expired), maxAge: 0 });
  response.cookies.set(CSRF_COOKIE, '', { ...csrfCookieOptions(expired), maxAge: 0 });
  response.headers.set('Cache-Control', 'no-store');
}

export function unauthorized(message = 'Authentication is required'): SecurityError {
  return new SecurityError(401, 'authentication_required', message);
}

export function forbidden(
  message = 'You are not authorized to perform this action',
): SecurityError {
  return new SecurityError(403, 'forbidden', message);
}
