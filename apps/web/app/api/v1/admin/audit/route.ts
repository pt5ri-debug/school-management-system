import { NextResponse } from 'next/server';
import { listAuditPage } from '@/lib/security/admin';
import { jsonError } from '@/lib/security/errors';
import { requirePermission } from '@/lib/security/authorization';
import { auditQuerySchema } from '@/lib/security/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'security.audit.view');
    const url = new URL(request.url);
    const query = auditQuerySchema.parse(Object.fromEntries(url.searchParams));
    const page = await listAuditPage(context, query);
    return NextResponse.json(
      { events: page.items, pagination: page },
      {
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  } catch (error) {
    return jsonError(error);
  }
}
