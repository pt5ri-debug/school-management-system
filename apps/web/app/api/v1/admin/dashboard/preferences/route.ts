import { NextResponse } from 'next/server';
import { jsonError } from '@/lib/security/errors';
import { requireAuth } from '@/lib/security/authorization';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';
import { getDashboardPreferences, updateDashboardPreferences } from '@/lib/dashboard/preferences';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requireAuth(request);
    return NextResponse.json(
      { preferences: await getDashboardPreferences(context) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requireAuth(request);
    assertCsrf(request, context);
    return NextResponse.json(
      { preferences: await updateDashboardPreferences(context, await readJson(request)) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
