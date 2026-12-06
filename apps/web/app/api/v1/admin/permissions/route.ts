import { NextResponse } from 'next/server';
import { listPermissions } from '@/lib/security/admin';
import { jsonError } from '@/lib/security/errors';
import { requirePermission } from '@/lib/security/authorization';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'security.role.manage');
    return NextResponse.json(
      { permissions: await listPermissions(context) },
      {
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  } catch (error) {
    return jsonError(error);
  }
}
