import { NextResponse } from 'next/server';
import { listAudit } from '@/lib/security/admin';
import { jsonError } from '@/lib/security/errors';
import { requirePermission } from '@/lib/security/authorization';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'security.audit.view');
    const url = new URL(request.url);
    const limit = Number(url.searchParams.get('limit') ?? '100');
    return NextResponse.json(
      { events: await listAudit(context, Number.isFinite(limit) ? limit : 100) },
      {
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  } catch (error) {
    return jsonError(error);
  }
}
