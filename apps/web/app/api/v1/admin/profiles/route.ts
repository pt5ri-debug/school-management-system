import { NextResponse } from 'next/server';
import { createProfile, listProfiles } from '@/lib/security/admin';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';
import { requirePermission } from '@/lib/security/authorization';
import { createProfileSchema, profileListQuerySchema } from '@/lib/security/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'security.user.profile');
    const url = new URL(request.url);
    const query = profileListQuerySchema.parse(Object.fromEntries(url.searchParams));
    return NextResponse.json(
      { profiles: await listProfiles(context, query) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'security.user.profile');
    assertCsrf(request, context);
    const input = createProfileSchema.parse(await readJson(request));
    const profile = await createProfile(context, input);
    return NextResponse.json(
      { profile },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
