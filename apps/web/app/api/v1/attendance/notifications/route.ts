import { NextResponse } from 'next/server';
import { notificationQueryFrom } from '@/lib/attendance/http';
import { listMyNotifications } from '@/lib/attendance/notifications';
import { requireAuth } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requireAuth(request);
    const page = await listMyNotifications(context, notificationQueryFrom(request));
    return NextResponse.json(
      { notifications: page.items, pagination: page },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
