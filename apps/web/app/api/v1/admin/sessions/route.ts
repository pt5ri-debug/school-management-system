import { NextResponse } from 'next/server';
import { listAllSessions } from '@/lib/security/admin';
import { jsonError } from '@/lib/security/errors';
import { requirePermission } from '@/lib/security/authorization';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'security.session.manage');
    const url = new URL(request.url);
    const limit = Number(url.searchParams.get('limit') ?? '100');
    return NextResponse.json(
      { sessions: await listAllSessions(context, Number.isFinite(limit) ? limit : 100) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
