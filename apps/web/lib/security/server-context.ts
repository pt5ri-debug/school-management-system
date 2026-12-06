import 'server-only';
import { cookies } from 'next/headers';
import { CSRF_COOKIE, SESSION_COOKIE } from './constants';
import { loadSessionByToken, type AuthContext } from './session';

export async function getServerSession(): Promise<AuthContext | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  return token ? loadSessionByToken(token) : null;
}

export async function getServerCsrfToken(): Promise<string | null> {
  const cookieStore = await cookies();
  return cookieStore.get(CSRF_COOKIE)?.value ?? null;
}
