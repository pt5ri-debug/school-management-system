export async function adminApi(
  path: string,
  method: string,
  csrfToken: string | null,
  body?: unknown,
): Promise<Record<string, unknown>> {
  if (!csrfToken) throw new Error('Your session is missing a CSRF token. Sign in again.');
  const response = await fetch(path, {
    method,
    credentials: 'same-origin',
    headers: {
      'x-csrf-token': csrfToken,
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data =
    response.status === 204
      ? {}
      : ((await response.json().catch(() => ({}))) as Record<string, unknown>);
  if (!response.ok) {
    throw new Error(typeof data.message === 'string' ? data.message : 'The action failed.');
  }
  return data;
}

export function value(form: FormData, name: string): string {
  return String(form.get(name) ?? '').trim();
}

export function values(form: FormData, name: string): string[] {
  return form
    .getAll(name)
    .map((item) => String(item))
    .filter(Boolean);
}
