import { NextResponse } from 'next/server';
import { createUser, listUsersPage } from '@/lib/security/admin';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';
import { requirePermission } from '@/lib/security/authorization';
import { createUserSchema, userListQuerySchema } from '@/lib/security/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'security.user.view');
    const url = new URL(request.url);
    const query = userListQuerySchema.parse(Object.fromEntries(url.searchParams));
    const page = await listUsersPage(context, query);
    return NextResponse.json(
      { users: page.items, pagination: page },
      {
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'security.user.create');
    assertCsrf(request, context);
    const input = createUserSchema.parse(await readJson(request));
    const user = await createUser(context, input);
    return NextResponse.json({ user }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return jsonError(error);
  }
}
