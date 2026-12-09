import { NextResponse } from 'next/server';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';
import { requireAuth } from '@/lib/security/authorization';
import {
  archiveNotification,
  getNotificationPreferences,
  listMyNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  unreadNotificationCount,
  updateNotificationPreferences,
} from '@/lib/communications/notifications';
import {
  notificationPreferenceSchema,
  notificationQuerySchema,
} from '@/lib/communications/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ path: string[] }> };

function ok(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

function queryObject(request: Request): Record<string, string> {
  return Object.fromEntries(new URL(request.url).searchParams.entries());
}

export async function GET(request: Request, routeContext: RouteContext): Promise<Response> {
  try {
    const context = await requireAuth(request);
    const segments = (await routeContext.params).path ?? [];
    if (segments.length === 1 && segments[0] === 'preferences') {
      return ok({ preferences: await getNotificationPreferences(context) });
    }
    if (segments.length === 1 && segments[0] === 'count') {
      return ok({ unread: await unreadNotificationCount(context) });
    }
    if (segments.length === 0) {
      const input = notificationQuerySchema.parse(queryObject(request));
      return ok(await listMyNotifications(context, input));
    }
    return ok({ error: 'not_found', message: 'Route not found' }, 404);
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request, routeContext: RouteContext): Promise<Response> {
  try {
    assertSameOrigin(request);
    const context = await requireAuth(request);
    assertCsrf(request, context);
    const segments = (await routeContext.params).path ?? [];
    if (segments.length === 1 && segments[0] === 'preferences') {
      const input = notificationPreferenceSchema.parse(await readJson(request));
      return ok({ preferences: await updateNotificationPreferences(context, input.preferences) });
    }
    if (segments.length === 1 && segments[0] === 'read-all') {
      return ok(await markAllNotificationsRead(context));
    }
    if (segments.length === 1 && segments[0] === 'archive-all-read') {
      const result = await listMyNotifications(context, { pageSize: 100, status: 'READ' });
      let archived = 0;
      for (const notification of result.items) {
        await archiveNotification(context, notification.id);
        archived += 1;
      }
      return ok({ archived });
    }
    if (segments.length === 2 && segments[1] === 'read' && segments[0]) {
      return ok(await markNotificationRead(context, segments[0]));
    }
    if (segments.length === 2 && segments[1] === 'archive' && segments[0]) {
      return ok(await archiveNotification(context, segments[0]));
    }
    return ok({ error: 'not_found', message: 'Route not found' }, 404);
  } catch (error) {
    return jsonError(error);
  }
}
